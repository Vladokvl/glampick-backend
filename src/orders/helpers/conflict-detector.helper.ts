import { ConflictException } from '@nestjs/common';
import { OrderStatus } from '../../generated/prisma/enums';
import { startOfDay, subMinutes, addMinutes } from 'date-fns';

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
  sharedAssetId?: string | null,
  blockServicesFullCheckInDay: boolean = true,
  locationId?: string,
) {
  const now = new Date();
  const effectiveServiceCheckIn = blockServicesFullCheckInDay
    ? startOfDay(checkIn)
    : checkIn;

  // 1. Перевірка закритих дат (Blackout dates як для конкретного будиночка, так і для всього комплексу)
  if (tx.blackoutDate?.findFirst) {
    const blackoutWhere: any = {
      startDate: { lte: checkOut },
      endDate: { gte: checkIn },
    };

    if (locationId) {
      blackoutWhere.OR = [
        { accommodationId },
        { locationId, accommodationId: null, serviceId: null },
      ];
    } else {
      blackoutWhere.accommodationId = accommodationId;
    }

    const blackout = await tx.blackoutDate.findFirst({
      where: blackoutWhere,
    });

    if (blackout) {
      throw new ConflictException(
        `Обрані дати закриті для бронювання (${blackout.reason || 'технічне обслуговування комплексу'})`,
      );
    }
  }

  const whereClause: any = {
    order: {
      status: { in: ACTIVE_BLOCKING_STATUSES },
      OR: [
        { status: { not: OrderStatus.PENDING_PAYMENT } },
        { expiresAt: { gt: now } },
      ],
    },
  };

  if (sharedAssetId) {
    whereClause.OR = [
      {
        accommodationId,
        blockStartTime: { lt: checkOut },
        blockEndTime: { gt: checkIn },
      },
      {
        sharedAssetId,
        blockStartTime: { lt: checkOut },
        blockEndTime: { gt: effectiveServiceCheckIn },
      },
    ];
  } else {
    whereClause.accommodationId = accommodationId;
    whereClause.blockStartTime = { lt: checkOut };
    whereClause.blockEndTime = { gt: checkIn };
  }

  const conflict = await tx.orderItem.findFirst({
    where: whereClause,
  });

  if (conflict) {
    throw new ConflictException(
      'Вибачте, обрані дати для цього будиночка (або прив’язаної СПА-зони) щойно були зайняті іншим користувачем',
    );
  }
}

export interface SharedAssetCheckOptions {
  serviceId?: string;
  ignoreOrderItemId?: string | null;
  isResidentAddon?: boolean;
  slotMode?: string;
  bufferBeforeMin?: number;
  locationId?: string;
}

export async function assertSharedAssetFree(
  tx: any,
  sharedAssetId: string | null | undefined,
  blockStart: Date,
  blockEnd: Date,
  options?: SharedAssetCheckOptions,
) {
  if (!sharedAssetId && !options?.serviceId) return;

  const now = new Date();
  const bufferBefore =
    options?.slotMode === 'DYNAMIC_STEP' && !options?.isResidentAddon
      ? (options?.bufferBeforeMin ?? 0)
      : 0;

  // У режимі DYNAMIC_STEP симетрично враховуємо час на розтопку/підготовку перед та після сеансу
  const effectiveCheckStart =
    bufferBefore > 0 ? subMinutes(blockStart, bufferBefore) : blockStart;
  const effectiveCheckEnd =
    bufferBefore > 0 ? addMinutes(blockEnd, bufferBefore) : blockEnd;

  // 1. Перевірка закритих дат/годин для послуги (Blackout dates)
  if (tx.blackoutDate?.findFirst && options?.serviceId) {
    const blackoutWhere: any = {
      startDate: { lte: effectiveCheckEnd },
      endDate: { gte: effectiveCheckStart },
      OR: [
        { serviceId: options.serviceId },
        ...(options?.locationId
          ? [{ locationId: options.locationId, accommodationId: null, serviceId: null }]
          : []),
      ],
    };

    const blackout = await tx.blackoutDate.findFirst({
      where: blackoutWhere,
    });

    if (blackout) {
      throw new ConflictException(
        `Обраний час для послуги недоступний (${blackout.reason || 'технічне обслуговування комплексу'})`,
      );
    }
  }

  const whereClause: any = {
    order: {
      status: { in: ACTIVE_BLOCKING_STATUSES },
      OR: [
        { status: { not: OrderStatus.PENDING_PAYMENT } },
        { expiresAt: { gt: now } },
      ],
    },
    blockStartTime: { lt: effectiveCheckEnd },
    blockEndTime: { gt: effectiveCheckStart },
  };

  if (sharedAssetId) {
    whereClause.sharedAssetId = sharedAssetId;
  } else if (options?.serviceId) {
    whereClause.serviceId = options.serviceId;
    whereClause.sharedAssetId = null;
  }

  if (options?.ignoreOrderItemId) {
    whereClause.id = { not: options.ignoreOrderItemId };
  }

  const conflict = await tx.orderItem.findFirst({
    where: whereClause,
  });

  if (conflict) {
    throw new ConflictException(
      sharedAssetId
        ? 'Вибачте, цей фізичний об’єкт (чан/СПА/зона) вже заброньований на обраний час або перебуває на підготовці'
        : 'Вибачте, ця послуга вже заброньована на обраний час або перебуває на підготовці',
    );
  }
}
