import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { prisma } from '../lib/prisma';
import { EventsGateway } from '../events/events.gateway';
import { OrderStatus, PaymentStatus } from '../generated/prisma/enums';

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(private readonly eventsGateway: EventsGateway) {}

  /**
   * Runs every minute to find and cancel orders where the 15-minute payment window expired.
   * Emits slot:release over WebSockets so dates and slots are freed immediately on guest calendars.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleReleaseExpiredOrders(): Promise<{ releasedCount: number }> {
    const now = new Date();

    const expiredOrders = await prisma.order.findMany({
      where: {
        status: { in: [OrderStatus.PENDING_PAYMENT, OrderStatus.PENDING_CONFIRMATION] },
        expiresAt: { lt: now },
      },
      include: {
        items: {
          select: {
            accommodationId: true,
            serviceId: true,
          },
        },
      },
    });

    if (expiredOrders.length === 0) {
      return { releasedCount: 0 };
    }

    this.logger.log(
      `Found ${expiredOrders.length} expired orders (payment or confirmation timeout). Releasing slots...`,
    );

    let releasedCount = 0;

    for (const order of expiredOrders) {
      try {
        const updateResult = await prisma.order.updateMany({
          where: {
            id: order.id,
            status: { in: [OrderStatus.PENDING_PAYMENT, OrderStatus.PENDING_CONFIRMATION] },
          },
          data: {
            status: OrderStatus.CANCELLED,
            paymentStatus:
              order.status === OrderStatus.PENDING_PAYMENT
                ? PaymentStatus.FAILED
                : PaymentStatus.UNPAID,
          },
        });

        if (updateResult.count === 0) {
          continue;
        }

        // Broadcast slot release to everyone viewing this location
        this.eventsGateway.notifySlotRelease({
          locationId: order.locationId,
          orderId: order.id,
          accommodationId: order.items[0]?.accommodationId ?? undefined,
        });

        this.logger.log(
          `Released expired order ${order.id} for location ${order.locationId}`,
        );
        releasedCount++;
      } catch (error) {
        this.logger.error(
          `Failed to release expired order ${order.id}:`,
          error,
        );
      }
    }

    return { releasedCount };
  }

  /**
   * Runs every hour to mark confirmed orders as COMPLETED after their stay/session ends.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async handleCompletePastOrders(): Promise<{ completedCount: number }> {
    const now = new Date();

    const activeOrders = await prisma.order.findMany({
      where: {
        status: OrderStatus.CONFIRMED,
      },
      include: {
        items: {
          select: {
            endTime: true,
            blockEndTime: true,
          },
        },
      },
    });

    let completedCount = 0;

    for (const order of activeOrders) {
      if (!order.items || order.items.length === 0) continue;

      const allItemsEnded = order.items.every((item) => {
        const itemEnd = item.endTime || item.blockEndTime;
        return itemEnd && itemEnd < now;
      });

      if (allItemsEnded) {
        await prisma.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.CONFIRMED,
          },
          data: {
            status: OrderStatus.COMPLETED,
          },
        });
        completedCount++;
      }
    }

    if (completedCount > 0) {
      this.logger.log(`Auto-completed ${completedCount} past confirmed orders.`);
    }

    return { completedCount };
  }
}
