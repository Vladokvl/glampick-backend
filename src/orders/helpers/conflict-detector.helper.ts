import { ConflictException } from '@nestjs/common';
import { OrderStatus } from '../../generated/prisma/enums';

const ACTIVE_BLOCKING_STATUSES = [
  OrderStatus.CONFIRMED,
  OrderStatus.PENDING_CONFIRMATION,
  OrderStatus.PENDING_PAYMENT,
];

export async function assertAccommodationFree(
  tx: any,
  accommodationId: string,
  checkIn: Date,
  checkOut: Date,
) {
  const now = new Date();

  // Find any overlapping active booking
  const conflict = await tx.orderItem.findFirst({
    where: {
      accommodationId,
      order: {
        status: { in: ACTIVE_BLOCKING_STATUSES },
        OR: [
          { status: { not: OrderStatus.PENDING_PAYMENT } },
          { expiresAt: { gt: now } },
        ],
      },
      blockStartTime: { lt: checkOut },
      blockEndTime: { gt: checkIn },
    },
  });

  if (conflict) {
    throw new ConflictException(
      'Вибачте, обрані дати для цього будиночка щойно були зайняті іншим користувачем',
    );
  }
}

export async function assertSharedAssetFree(
  tx: any,
  sharedAssetId: string | null | undefined,
  blockStart: Date,
  blockEnd: Date,
) {
  if (!sharedAssetId) return;

  const now = new Date();

  const conflict = await tx.orderItem.findFirst({
    where: {
      sharedAssetId,
      order: {
        status: { in: ACTIVE_BLOCKING_STATUSES },
        OR: [
          { status: { not: OrderStatus.PENDING_PAYMENT } },
          { expiresAt: { gt: now } },
        ],
      },
      blockStartTime: { lt: blockEnd },
      blockEndTime: { gt: blockStart },
    },
  });

  if (conflict) {
    throw new ConflictException(
      'Вибачте, спільне обладнання (чан/сауна) вже заброньоване на цей час або буфер підготовки',
    );
  }
}
