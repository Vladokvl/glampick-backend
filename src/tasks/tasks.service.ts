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
        status: OrderStatus.PENDING_PAYMENT,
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
      `Found ${expiredOrders.length} expired pending payment orders. Releasing slots...`,
    );

    let releasedCount = 0;

    for (const order of expiredOrders) {
      try {
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.CANCELLED,
            paymentStatus: PaymentStatus.FAILED,
          },
        });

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
}
