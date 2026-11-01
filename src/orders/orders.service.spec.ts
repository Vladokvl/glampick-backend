import { OrdersService } from './orders.service';
import { PricingEngineService } from '../pricing/pricing-engine.service';
import { EventsGateway } from '../events/events.gateway';
import { prisma } from '../lib/prisma';
import {
  BookingType,
  OrderStatus,
  PaymentStatus,
  PaymentType,
} from '../generated/prisma/enums';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

jest.mock('../lib/prisma', () => ({
  prisma: {
    location: { findUnique: jest.fn() },
    accommodation: { findUnique: jest.fn() },
    service: { findUnique: jest.fn() },
    order: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    orderItem: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    orderItemOption: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

describe('OrdersService', () => {
  let service: OrdersService;
  let pricingEngine: jest.Mocked<PricingEngineService>;
  let eventsGateway: jest.Mocked<EventsGateway>;

  const mockLocation = {
    id: 'loc-1',
    name: 'Glamping Paradise',
    isPublished: true,
    allowManualBooking: true,
    allowDeposit: true,
    depositPercent: 30,
    currency: 'UAH',
  };

  const mockAccommodation = {
    id: 'acc-1',
    locationId: 'loc-1',
    name: 'Dome 1',
    capacityMax: 4,
    minNights: 2,
    sharedAssetId: null,
  };

  beforeEach(() => {
    pricingEngine = {
      calculateAccommodationPrice: jest.fn(),
      calculateServicePrice: jest.fn(),
    } as any;

    eventsGateway = {
      notifySlotHold: jest.fn(),
      notifySlotRelease: jest.fn(),
      notifySlotBooked: jest.fn(),
    } as any;

    const notificationsService = {
      sendOrderReceived: jest.fn().mockResolvedValue(true),
      sendOrderConfirmed: jest.fn().mockResolvedValue(true),
      sendOrderCancelled: jest.fn().mockResolvedValue(true),
      sendHostNewBooking: jest.fn().mockResolvedValue(true),
    } as any;

    service = new OrdersService(
      pricingEngine,
      eventsGateway,
      notificationsService,
    );
    jest.clearAllMocks();
  });

  describe('getCheckoutConfig', () => {
    it('should return location checkout config if published', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);

      const result = await service.getCheckoutConfig('loc-1');
      expect(result).toEqual(mockLocation);
    });

    it('should throw NotFoundException if location is not found', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.getCheckoutConfig('unknown')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createOrder - Policies and Validation', () => {
    it('should throw BadRequestException if manual booking is not allowed', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue({
        ...mockLocation,
        allowManualBooking: false,
      });

      await expect(
        service.createOrder({
          locationId: 'loc-1',
          bookingType: BookingType.MANUAL_CONFIRMATION,
          guestName: 'John Doe',
          guestEmail: 'john@example.com',
          guestPhone: '+380951112233',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if deposit is not allowed by host', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue({
        ...mockLocation,
        allowDeposit: false,
      });

      await expect(
        service.createOrder({
          locationId: 'loc-1',
          bookingType: BookingType.ONLINE_PAYMENT,
          paymentType: PaymentType.DEPOSIT,
          guestName: 'John Doe',
          guestEmail: 'john@example.com',
          guestPhone: '+380951112233',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if stay is less than minNights', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);
      (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(
        mockAccommodation,
      );

      await expect(
        service.createOrder({
          locationId: 'loc-1',
          bookingType: BookingType.ONLINE_PAYMENT,
          guestName: 'John Doe',
          guestEmail: 'john@example.com',
          guestPhone: '+380951112233',
          accommodationId: 'acc-1',
          checkInDate: '2026-10-01',
          checkOutDate: '2026-10-02', // 1 night, min is 2
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if accommodation is already booked', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);
      (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(
        mockAccommodation,
      );
      pricingEngine.calculateAccommodationPrice.mockResolvedValue({
        totalPrice: 5000,
        depositAmount: 1500,
        days: [],
        discounts: [],
      } as any);

      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          orderItem: {
            findFirst: jest.fn().mockResolvedValue({ id: 'existing-conflict' }),
          },
        };
        return callback(tx);
      });

      await expect(
        service.createOrder({
          locationId: 'loc-1',
          bookingType: BookingType.ONLINE_PAYMENT,
          guestName: 'John Doe',
          guestEmail: 'john@example.com',
          guestPhone: '+380951112233',
          accommodationId: 'acc-1',
          checkInDate: '2026-11-01',
          checkOutDate: '2026-11-03',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('createOrder - Successful creation', () => {
    it('should create order, hold slot and return tracking info', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);
      (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(
        mockAccommodation,
      );
      pricingEngine.calculateAccommodationPrice.mockResolvedValue({
        totalPrice: 6000,
        depositAmount: 1800,
        days: [],
        discounts: [],
      } as any);

      const mockCreatedOrder = {
        id: 'ord-123',
        locationId: 'loc-1',
        status: OrderStatus.PENDING_PAYMENT,
        totalPrice: 6000,
        depositAmount: 1800,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      };

      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          orderItem: {
            findFirst: jest.fn().mockResolvedValue(null), // no conflict
            create: jest.fn(),
          },
          order: {
            create: jest.fn().mockResolvedValue(mockCreatedOrder),
          },
        };
        return callback(tx);
      });

      const result = await service.createOrder({
        locationId: 'loc-1',
        bookingType: BookingType.ONLINE_PAYMENT,
        paymentType: PaymentType.DEPOSIT,
        guestName: 'John Doe',
        guestEmail: 'john@example.com',
        guestPhone: '+380951112233',
        accommodationId: 'acc-1',
        checkInDate: '2026-11-01',
        checkOutDate: '2026-11-03',
      });

      expect(result).toBeDefined();
      expect(result.orderId).toBe('ord-123');
      expect(result.status).toBe(OrderStatus.PENDING_PAYMENT);
      expect(result.cancellationSecretToken).toBeDefined();
      expect(result.publicToken).toBeDefined();
      expect(result.trackingUrl).toBe(`/booking/${result.publicToken}`);
      expect(eventsGateway.notifySlotHold).toHaveBeenCalledTimes(1);
    });
  });

  describe('cancelOrderByGuest', () => {
    it('should cancel booking and broadcast slot release', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue({
        id: 'ord-1',
        locationId: 'loc-1',
        status: OrderStatus.PENDING_PAYMENT,
        totalPrice: 5000,
        currency: 'UAH',
        items: [],
      });

      (prisma.order.update as jest.Mock).mockResolvedValue({
        id: 'ord-1',
        status: OrderStatus.CANCELLED,
      });

      const result = await service.cancelOrderByGuest({ token: 'secret-token' });
      expect(result.success).toBe(true);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: { status: OrderStatus.CANCELLED },
      });
      expect(eventsGateway.notifySlotRelease).toHaveBeenCalledTimes(1);
    });
  });
});
