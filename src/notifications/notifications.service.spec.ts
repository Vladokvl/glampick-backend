import { NotificationsService } from './notifications.service';
import { ConfigService } from '@nestjs/config';

jest.mock('resend', () => {
  return {
    Resend: jest.fn().mockImplementation(() => ({
      emails: {
        send: jest.fn().mockResolvedValue({
          data: { id: 'mock-email-id-123' },
          error: null,
        }),
      },
    })),
  };
});

describe('NotificationsService', () => {
  let service: NotificationsService;
  let configService: jest.Mocked<ConfigService>;

  const mockOrder = {
    id: 'ord-12345678',
    guestName: 'Vladyslav',
    guestEmail: 'guest@example.com',
    guestPhone: '+380951112233',
    locationName: 'Carpathian Glamping',
    totalPrice: 4500,
    currency: 'UAH',
    cancellationSecretToken: 'secret-token-uuid',
    checkInDate: '2026-10-01',
    checkOutDate: '2026-10-03',
  };

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'RESEND_KEY') return 'test_key';
        if (key === 'RESEND_FROM') return 'onboarding@resend.dev';
        return null;
      }),
    } as any;

    service = new NotificationsService(configService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should send order received email', async () => {
    const result = await service.sendOrderReceived(mockOrder);
    expect(result).toBe(true);
  });

  it('should send order confirmed email', async () => {
    const result = await service.sendOrderConfirmed(mockOrder);
    expect(result).toBe(true);
  });

  it('should send order cancelled email', async () => {
    const result = await service.sendOrderCancelled(mockOrder);
    expect(result).toBe(true);
  });

  it('should send host new booking email', async () => {
    const result = await service.sendHostNewBooking(
      mockOrder,
      'host@example.com',
    );
    expect(result).toBe(true);
  });

  it('should gracefully return false if recipient email is missing', async () => {
    const result = await service.sendOrderReceived({
      ...mockOrder,
      guestEmail: null,
    });
    expect(result).toBe(false);
  });
});
