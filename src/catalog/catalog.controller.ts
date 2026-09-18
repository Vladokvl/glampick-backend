import { Controller, Get, Param } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { Public } from '../auth/decorators/public.decorator';

@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  /**
   * 1. Список активних локацій для каталогу
   */
  @Get('locations')
  async getLocations() {
    return this.catalogService.getPublishedLocations();
  }

  /**
   * 2. Детальна інформація про комплекс відпочинку
   */
  @Get('locations/:id')
  async getLocationDetails(@Param('id') id: string) {
    return this.catalogService.getLocationDetails(id);
  }

  /**
   * 3. Будиночки та котеджі комплексу з базовими цінами
   */
  @Get('locations/:id/accommodations')
  async getLocationAccommodations(@Param('id') id: string) {
    return this.catalogService.getLocationAccommodations(id);
  }

  /**
   * 4. Послуги комплексу для замовлення "з вулиці" (без проживання)
   */
  @Get('locations/:id/services')
  async getLocationServices(@Param('id') id: string) {
    return this.catalogService.getLocationStandaloneServices(id);
  }

  /**
   * 5. Послуги-аддони для конкретного будиночка (зі спец-цінами та безлімітом)
   */
  @Get('accommodations/:id/addons')
  async getAccommodationAddons(@Param('id') id: string) {
    return this.catalogService.getAccommodationAddons(id);
  }
}
