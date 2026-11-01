import {
  Controller,
  Post,
  Get,
  Body,
  Param,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDto, OrderItemServiceDto } from './dto/create-order.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @ApiOperation({ summary: 'Отримати налаштування чекауту локації (політика оплат, завдаток, валюта)' })
  @Get('checkout-config/:locationId')
  async getCheckoutConfig(@Param('locationId') locationId: string) {
    return this.ordersService.getCheckoutConfig(locationId);
  }

  @ApiOperation({ summary: 'Публічний чекаут гостя (анонімне бронювання без реєстрації)' })
  @Post()
  async createOrder(@Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(dto);
  }

  @ApiOperation({ summary: 'Перегляд електронного квитка та статусу замовлення за секретним токеном' })
  @Get('track/:token')
  async trackOrder(@Param('token') token: string) {
    return this.ordersService.trackOrderByToken(token);
  }

  @ApiOperation({ summary: 'Дозамовлення додаткової послуги (чану/джакузі) гостем за секретним токеном квитка' })
  @Post('track/:token/items')
  async addServiceByToken(
    @Param('token') token: string,
    @Body() dto: OrderItemServiceDto,
  ) {
    return this.ordersService.addServiceItemByToken(token, dto);
  }

  @ApiOperation({ summary: 'Самостійне скасування замовлення гостем за токеном скасування' })
  @Post('cancel')
  async cancelOrder(@Body() dto: CancelOrderDto) {
    return this.ordersService.cancelOrderByGuest(dto);
  }
}
