import { CatalogService } from './catalog.service';
import { prisma } from '../lib/prisma';
import { NotFoundException } from '@nestjs/common';

jest.mock('../lib/prisma', () => ({
  prisma: {
    location: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    accommodation: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    service: {
      findMany: jest.fn(),
    },
  },
}));

describe('CatalogService', () => {
  let service: CatalogService;

  const mockLocation = {
    id: 'loc-1',
    name: 'Karpaty Glamp',
    description: 'Eco-paradise in the mountains',
    address: 'Mountain St. 1',
    city: 'Yaremche',
    phone: '+380951112233',
    images: ['https://example.com/img1.jpg'],
    currency: 'UAH',
    isPublished: true,
  };

  beforeEach(() => {
    service = new CatalogService();
    jest.clearAllMocks();
  });

  describe('getPublishedLocations', () => {
    it('should return published locations list', async () => {
      (prisma.location.findMany as jest.Mock).mockResolvedValue([mockLocation]);

      const result = await service.getPublishedLocations();
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('loc-1');
    });
  });

  describe('getLocationDetails', () => {
    it('should return location details if published', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);

      const result = await service.getLocationDetails('loc-1');
      expect(result).toEqual(mockLocation);
    });

    it('should throw NotFoundException if location is unpublished or missing', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.getLocationDetails('loc-2')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getLocationAccommodations', () => {
    it('should return accommodations with computed base prices', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);
      (prisma.accommodation.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'acc-1',
          name: 'Dome 1',
          pricePerNight: 5000,
          pricingTemplate: null,
          capacityIncluded: 2,
          capacityMax: 4,
          minNights: 1,
          checkInTime: '14:00',
          checkOutTime: '11:00',
        },
      ]);

      const result = await service.getLocationAccommodations('loc-1');
      expect(result).toHaveLength(1);
      expect(result[0].pricePerNight).toBe(5000);
    });
  });

  describe('getLocationStandaloneServices', () => {
    it('should return services available for standalone booking with options', async () => {
      (prisma.location.findUnique as jest.Mock).mockResolvedValue(mockLocation);
      (prisma.service.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'srv-1',
          name: 'Hot Tub',
          basePrice: 3500,
          durationMinutes: 120,
          options: [{ id: 'opt-1', name: 'Citrus', price: 500 }],
        },
      ]);

      const result = await service.getLocationStandaloneServices('loc-1');
      expect(result).toHaveLength(1);
      expect(result[0].price).toBe(3500);
      expect(result[0].options).toHaveLength(1);
    });
  });

  describe('getAccommodationAddons', () => {
    it('should return linked addons with special price, unlimited time, and options', async () => {
      (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue({
        id: 'acc-1',
        isActive: true,
        services: [
          {
            isFreeWithStay: false,
            specialPrice: 1500,
            isUnlimitedTime: true,
            service: {
              id: 'srv-1',
              name: 'Carpathian Chan',
              basePrice: 3500,
              isActive: true,
              durationMinutes: 120,
              options: [
                { id: 'opt-1', name: 'Citrus', price: 500 },
                { id: 'opt-2', name: 'Pine', price: 500 },
              ],
            },
          },
        ],
      });

      const result = await service.getAccommodationAddons('acc-1');
      expect(result).toHaveLength(1);
      expect(result[0].price).toBe(1500); // special price for guests!
      expect(result[0].isUnlimitedTime).toBe(true); // unlimited evening time!
      expect(result[0].options).toHaveLength(2); // citrus and pine options!
    });
  });
});
