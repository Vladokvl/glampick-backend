import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { PricingEngineService } from './pricing-engine.service';
import { CalculateAccommodationPriceDto } from './dto/calculate-accommodation.dto';
import { CalculateServicePriceDto } from './dto/calculate-service.dto';
import { Public } from '@/auth/decorators/public.decorator';

@Controller('pricing')
export class PricingController {
  constructor(private readonly pricingService: PricingEngineService) {}

  /**
   * Публічний розрахунок вартості проживання для гостя / кошика
   */
  @Public()
  @Post('calculate/accommodation')
  @HttpCode(HttpStatus.OK)
  async calculateAccommodationPrice(@Body() dto: CalculateAccommodationPriceDto) {
    return await this.pricingService.calculateAccommodationPrice(dto);
  }

  /**
   * Публічний розрахунок вартості послуги (чан, сауна тощо)
   */
  @Public()
  @Post('calculate/service')
  @HttpCode(HttpStatus.OK)
  async calculateServicePrice(@Body() dto: CalculateServicePriceDto) {
    return await this.pricingService.calculateServicePrice(dto);
  }
}
