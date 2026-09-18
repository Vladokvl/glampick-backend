import {
  Controller,
  Post,
  Get,
  Body,
  Param,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /**
   * 1. Отримати налаштування чекауту локації (ручне підтвердження, завдаток, валюта)
   */
  @Get('checkout-config/:locationId')
  async getCheckoutConfig(@Param('locationId') locationId: string) {
    return this.ordersService.getCheckoutConfig(locationId);
  }

  /**
   * 2. Публічне створення замовлення (чекаут без обовʼязкової реєстрації)
   */
  @Post()
  async createOrder(@Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(dto);
  }

  /**
   * 3. Перегляд статусу та квитка замовлення за персональним токеном
   */
  @Get('track/:token')
  async trackOrder(@Param('token') token: string) {
    return this.ordersService.trackOrderByToken(token);
  }

  /**
   * 4. Самостійне скасування замовлення гостем за токеном
   */
  @Post('cancel')
  async cancelOrder(@Body() dto: CancelOrderDto) {
    return this.ordersService.cancelOrderByGuest(dto);
  }
}
