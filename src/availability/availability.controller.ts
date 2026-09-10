import { Controller, Get, Query } from '@nestjs/common';
import { AvailabilityService } from './availability.service';
import { MonthCalendarDto } from './dto/month-calendar.dto';
import { ServiceSlotsDto } from './dto/service-slots.dto';
import { SearchAccommodationsDto } from './dto/search-accommodations.dto';
import { Public } from '@/auth/decorators/public.decorator';

@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  /**
   * 1. Легкий календар на місяць для конкретного будиночка (з цінами на кожен день)
   */
  @Public()
  @Get('accommodation-calendar')
  async getAccommodationCalendar(@Query() dto: MonthCalendarDto) {
    return await this.availabilityService.getAccommodationMonthCalendar(dto);
  }

  /**
   * 2. Легкий календар на місяць для послуги (чан, сауна тощо)
   */
  @Public()
  @Get('service-calendar')
  async getServiceCalendar(@Query() dto: MonthCalendarDto) {
    return await this.availabilityService.getServiceMonthCalendar(dto);
  }

  /**
   * 3. Погодинні тайм-слоти послуги на обраний день (з урахуванням буферів та SharedAsset)
   */
  @Public()
  @Get('service-slots')
  async getServiceSlots(@Query() dto: ServiceSlotsDto) {
    return await this.availabilityService.getServiceDaySlots(dto);
  }

  /**
   * 4. Пошук вільних будиночків по всій локації на обраний діапазон дат (Flow 1)
   */
  @Public()
  @Get('search')
  async searchAccommodations(@Query() dto: SearchAccommodationsDto) {
    return await this.availabilityService.searchAccommodations(dto);
  }
}
