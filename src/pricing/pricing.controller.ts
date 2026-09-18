import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PricingEngineService } from './pricing-engine.service';
import { CalculateAccommodationPriceDto } from './dto/calculate-accommodation.dto';
import { CalculateServicePriceDto } from './dto/calculate-service.dto';
import { Public } from '@/auth/decorators/public.decorator';

@ApiTags('Pricing')
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricingService: PricingEngineService) {}

  @ApiOperation({ summary: 'Публічний розрахунок вартості проживання (сезони, будні/вихідні, доплати, знижки)' })
  @Public()
  @Post('calculate/accommodation')
  @HttpCode(HttpStatus.OK)
  async calculateAccommodationPrice(@Body() dto: CalculateAccommodationPriceDto) {
    return await this.pricingService.calculateAccommodationPrice(dto);
  }

  @ApiOperation({ summary: 'Публічний розрахунок вартості послуги (чан, чаша, додаткові години, опції)' })
  @Public()
  @Post('calculate/service')
  @HttpCode(HttpStatus.OK)
  async calculateServicePrice(@Body() dto: CalculateServicePriceDto) {
    return await this.pricingService.calculateServicePrice(dto);
  }
}
