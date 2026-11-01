import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Catalog')
@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @ApiOperation({ summary: 'Список усіх опублікованих локацій для головної сторінки каталогу' })
  @Get('locations')
  async getLocations() {
    return this.catalogService.getPublishedLocations();
  }

  @ApiOperation({ summary: 'Детальна інформація про комплекс (фото, контакти, налаштування)' })
  @Get('locations/:id')
  async getLocationDetails(@Param('id') id: string) {
    return this.catalogService.getLocationDetails(id);
  }

  @ApiOperation({ summary: 'Список котеджів/куполів локації з базовими тарифами' })
  @Get('locations/:id/accommodations')
  async getLocationAccommodations(@Param('id') id: string) {
    return this.catalogService.getLocationAccommodations(id);
  }

  @ApiOperation({ summary: 'Послуги локації для бронювання "з вулиці" (без проживання)' })
  @Get('locations/:id/services')
  async getLocationServices(@Param('id') id: string) {
    return this.catalogService.getLocationStandaloneServices(id);
  }

  @ApiOperation({ summary: 'Послуги-аддони для конкретного котеджу (спец-ціни, безліміт, опції)' })
  @Get('accommodations/:id/addons')
  async getAccommodationAddons(@Param('id') id: string) {
    return this.catalogService.getAccommodationAddons(id);
  }

  @ApiOperation({ summary: 'Отримати дані конкретного будиночка за ID' })
  @Get('accommodations/:id')
  async getAccommodationById(@Param('id') id: string) {
    return this.catalogService.getAccommodationById(id);
  }

  @ApiOperation({ summary: 'Отримати дані конкретної послуги за ID' })
  @Get('services/:id')
  async getServiceById(@Param('id') id: string) {
    return this.catalogService.getServiceById(id);
  }
}
