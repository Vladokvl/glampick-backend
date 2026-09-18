import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AvailabilityService } from './availability.service';
import { MonthCalendarDto } from './dto/month-calendar.dto';
import { ServiceSlotsDto } from './dto/service-slots.dto';
import { SearchAccommodationsDto } from './dto/search-accommodations.dto';
import { Public } from '@/auth/decorators/public.decorator';

@ApiTags('Availability')
@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @ApiOperation({ summary: 'Легкий календар зайнятості на місяць для котеджу (з цінами на кожен день)' })
  @Public()
  @Get('accommodation-calendar')
  async getAccommodationCalendar(@Query() dto: MonthCalendarDto) {
    return await this.availabilityService.getAccommodationMonthCalendar(dto);
  }

  @ApiOperation({ summary: 'Легкий календар зайнятості на місяць для послуги (чан, баня тощо)' })
  @Public()
  @Get('service-calendar')
  async getServiceCalendar(@Query() dto: MonthCalendarDto) {
    return await this.availabilityService.getServiceMonthCalendar(dto);
  }

  @ApiOperation({ summary: 'Погодинні слоти послуги на день (з урахуванням буферів та спільного обладнання)' })
  @Public()
  @Get('service-slots')
  async getServiceSlots(@Query() dto: ServiceSlotsDto) {
    return await this.availabilityService.getServiceDaySlots(dto);
  }

  @ApiOperation({ summary: 'Пошук вільних будиночків комплексу на обрані дати з фінальною вартістю' })
  @Public()
  @Get('search')
  async searchAccommodations(@Query() dto: SearchAccommodationsDto) {
    return await this.availabilityService.searchAccommodations(dto);
  }
}
