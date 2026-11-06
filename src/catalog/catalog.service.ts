import { Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '../lib/prisma';

@Injectable()
export class CatalogService {
  /**
   * 1. Список усіх активних локацій для каталогу / головної сторінки
   */
  async getPublishedLocations() {
    return prisma.location.findMany({
      where: { isPublished: true },
      select: {
        id: true,
        name: true,
        description: true,
        address: true,
        city: true,
        phone: true,
        images: true,
        currency: true,
        allowManualBooking: true,
        allowDeposit: true,
        depositPercent: true,
        _count: {
          select: {
            accommodations: { where: { isActive: true } },
            services: { where: { isActive: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * 2. Детальна сторінка комплексу (галерея, опис, контакти, робочі години)
   */
  async getLocationDetails(locationId: string) {
    const location = await prisma.location.findUnique({
      where: { id: locationId },
      select: {
        id: true,
        name: true,
        description: true,
        address: true,
        city: true,
        phone: true,
        images: true,
        timezone: true,
        currency: true,
        workStartHour: true,
        workEndHour: true,
        maxDaysInAdvance: true,
        allowManualBooking: true,
        allowDeposit: true,
        depositPercent: true,
        isPublished: true,
      },
    });

    if (!location || !location.isPublished) {
      throw new NotFoundException('Локацію не знайдено або вона недоступна');
    }

    return location;
  }

  /**
   * 3. Список будиночків локації для вітрини
   */
  async getLocationAccommodations(locationId: string) {
    await this.getLocationDetails(locationId);

    const accommodations = await prisma.accommodation.findMany({
      where: {
        locationId,
        isActive: true,
      },
      include: {
        pricingTemplate: true,
        services: {
          include: {
            service: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return accommodations.map((acc) => {
      const effectivePrice =
        acc.pricePerNight ?? acc.pricingTemplate?.pricePerNight ?? 0;
      const effectiveWeekendPrice =
        acc.weekendPrice ?? acc.pricingTemplate?.weekendPrice ?? effectivePrice;
      const effectiveExtraGuestFee =
        acc.extraGuestFee ?? acc.pricingTemplate?.extraGuestFee ?? 0;

      return {
        id: acc.id,
        locationId: acc.locationId,
        name: acc.name,
        description: acc.description,
        images: acc.images,
        area: acc.area,
        bedrooms: acc.bedrooms,
        capacityIncluded: acc.capacityIncluded,
        capacityMax: acc.capacityMax,
        minNights: acc.minNights,
        checkInTime: acc.checkInTime,
        checkOutTime: acc.checkOutTime,
        pricePerNight: Number(effectivePrice),
        weekendPrice: Number(effectiveWeekendPrice),
        extraGuestFee: Number(effectiveExtraGuestFee),
        services: (acc.services || [])
          .filter((link) => link.service?.isActive)
          .map((link) => ({
            serviceId: link.serviceId,
            name: link.service.name,
            category: link.service.category,
            isFreeWithStay: link.isFreeWithStay,
            specialPrice: link.specialPrice ? Number(link.specialPrice) : undefined,
            isExclusiveToGuests: link.isExclusiveToGuests,
          })),
      };
    });
  }

  /**
   * 4. Послуги комплексу, доступні для бронювання "з вулиці" (без проживання)
   */
  async getLocationStandaloneServices(locationId: string) {
    await this.getLocationDetails(locationId);

    const services = await prisma.service.findMany({
      where: {
        locationId,
        isActive: true,
        isStandalone: true, // Тільки ті, які доступні без проживання
      },
      include: {
        options: {
          orderBy: { price: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    return services.map((s) => ({
      id: s.id,
      locationId: s.locationId,
      name: s.name,
      description: s.description,
      category: s.category,
      images: s.images || [],
      price: Number(s.basePrice),
      basePrice: Number(s.basePrice),
      durationMinutes: s.durationMinutes,
      pricePerExtraHour: s.pricePerExtraHour ? Number(s.pricePerExtraHour) : null,
      isStandalone: s.isStandalone,
      options: s.options.map((opt) => ({
        id: opt.id,
        name: opt.name,
        price: Number(opt.price),
      })),
    }));
  }

  /**
   * 5. Аддони для конкретного будиночка (послуги зі спец-цінами або безкоштовно + опції)
   */
  async getAccommodationAddons(accommodationId: string) {
    const accommodation = await prisma.accommodation.findUnique({
      where: { id: accommodationId },
      include: {
        location: true,
        services: {
          include: {
            service: {
              include: {
                options: {
                  orderBy: { price: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    if (!accommodation || !accommodation.isActive) {
      throw new NotFoundException('Будиночок не знайдено або він неактивний');
    }

    return accommodation.services
      .filter((link) => link.service.isActive)
      .map((link) => {
        const service = link.service;

        let effectivePrice = Number(service.basePrice);
        if (link.isFreeWithStay) {
          effectivePrice = 0;
        } else if (link.specialPrice !== null) {
          effectivePrice = Number(link.specialPrice);
        }

        return {
          serviceId: service.id,
          name: service.name,
          description: service.description,
          category: service.category,
          images: service.images || [],
          price: effectivePrice,
          isFreeWithStay: link.isFreeWithStay,
          isUnlimitedTime: link.isUnlimitedTime,
          usageRules: link.usageRules,
          defaultReadyTime: link.defaultReadyTime,
          baseDurationMinutes: service.durationMinutes,
          options: service.options.map((opt) => ({
            id: opt.id,
            name: opt.name,
            price: Number(opt.price),
          })),
        };
      });
  }

  /**
   * 6. Отримання котеджу за ID
   */
  async getAccommodationById(accommodationId: string) {
    const accommodation = await prisma.accommodation.findUnique({
      where: { id: accommodationId },
      include: {
        pricingTemplate: true,
        location: {
          select: {
            id: true,
            name: true,
            city: true,
            currency: true,
            timezone: true,
            isPublished: true,
          },
        },
      },
    });

    if (!accommodation || !accommodation.isActive || !accommodation.location?.isPublished) {
      throw new NotFoundException('Будиночок не знайдено або він недоступний');
    }

    return accommodation;
  }

  /**
   * 7. Отримання послуги за ID
   */
  async getServiceById(serviceId: string) {
    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      include: {
        options: true,
        location: {
          select: {
            id: true,
            name: true,
            city: true,
            currency: true,
            timezone: true,
            isPublished: true,
          },
        },
      },
    });

    if (!service || !service.isActive || !service.location?.isPublished) {
      throw new NotFoundException('Послугу не знайдено або вона недоступна');
    }

    return service;
  }
}
