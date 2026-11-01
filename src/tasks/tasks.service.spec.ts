import { TasksService } from './tasks.service';
import { EventsGateway } from '../events/events.gateway';
import { prisma } from '../lib/prisma';
import { OrderStatus, PaymentStatus } from '../generated/prisma/enums';

jest.mock('../lib/prisma', () => ({
  prisma: {
    order: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

describe('TasksService', () => {
  let service: TasksService;
  let eventsGateway: jest.Mocked<EventsGateway>;

  beforeEach(() => {
    eventsGateway = {
      notifySlotHold: jest.fn(),
      notifySlotRelease: jest.fn(),
      notifySlotBooked: jest.fn(),
    } as any;

    service = new TasksService(eventsGateway);
    jest.clearAllMocks();
  });

  it('should find expired orders, cancel them, and broadcast slot release', async () => {
    const expiredOrders = [
      {
        id: 'ord-expired-1',
        locationId: 'loc-1',
        status: OrderStatus.PENDING_PAYMENT,
        expiresAt: new Date(Date.now() - 5 * 60 * 1000), // expired 5 mins ago
        items: [{ accommodationId: 'acc-1', serviceId: null }],
      },
      {
        id: 'ord-expired-2',
        locationId: 'loc-2',
        status: OrderStatus.PENDING_PAYMENT,
        expiresAt: new Date(Date.now() - 10 * 60 * 1000),
        items: [{ accommodationId: null, serviceId: 'srv-1' }],
      },
    ];

    (prisma.order.findMany as jest.Mock).mockResolvedValue(expiredOrders);
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

    const result = await service.handleReleaseExpiredOrders();

    expect(result.releasedCount).toBe(2);
    expect(prisma.order.updateMany).toHaveBeenCalledTimes(2);
    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'ord-expired-1',
        status: { in: [OrderStatus.PENDING_PAYMENT, OrderStatus.PENDING_CONFIRMATION] },
      },
      data: {
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.FAILED,
      },
    });
    expect(eventsGateway.notifySlotRelease).toHaveBeenCalledTimes(2);
    expect(eventsGateway.notifySlotRelease).toHaveBeenCalledWith({
      locationId: 'loc-1',
      orderId: 'ord-expired-1',
      accommodationId: 'acc-1',
    });
  });

  it('should return 0 released orders when no expired orders exist', async () => {
    (prisma.order.findMany as jest.Mock).mockResolvedValue([]);

    const result = await service.handleReleaseExpiredOrders();

    expect(result.releasedCount).toBe(0);
    expect(prisma.order.update).not.toHaveBeenCalled();
    expect(eventsGateway.notifySlotRelease).not.toHaveBeenCalled();
  });

  it('should mark past confirmed orders as COMPLETED', async () => {
    const pastDate = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
    const activeOrders = [
      {
        id: 'ord-past-1',
        status: OrderStatus.CONFIRMED,
        items: [{ endTime: pastDate, blockEndTime: pastDate }],
      },
    ];

    (prisma.order.findMany as jest.Mock).mockResolvedValue(activeOrders);
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

    const result = await service.handleCompletePastOrders();

    expect(result.completedCount).toBe(1);
    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: 'ord-past-1', status: OrderStatus.CONFIRMED },
      data: { status: OrderStatus.COMPLETED },
    });
  });
});
