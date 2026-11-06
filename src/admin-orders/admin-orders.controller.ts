import { Controller, Get, Post, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { AdminOrdersService } from './admin-orders.service';
import { OrderFilterDto } from './dto/order-filter.dto';
import { AddServiceItemDto } from './dto/add-service-item.dto';
import { CreateManualOrderDto } from './dto/create-manual-order.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller()
export class AdminOrdersController {
  constructor(private readonly adminOrdersService: AdminOrdersService) {}

  @Get('locations/:locationId/admin/orders')
  findAllByLocation(
    @Param('locationId') locationId: string,
    @Query() filter: OrderFilterDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.findAllByLocation(locationId, filter, userId, role);
  }

  @Post('locations/:locationId/admin/orders')
  createManualOrder(
    @Param('locationId') locationId: string,
    @Body() dto: CreateManualOrderDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.createManualOrder(locationId, dto, userId, role);
  }

  @Get('admin/orders/:id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.findOne(id, userId, role);
  }

  @Patch('admin/orders/:id/confirm')
  confirm(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.confirm(id, userId, role);
  }

  @Patch('admin/orders/:id/mark-paid')
  markPaid(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.markPaid(id, userId, role);
  }

  @Patch('admin/orders/:id/cancel')
  cancel(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.cancel(id, userId, role);
  }

  @Patch('admin/orders/:id/complete')
  complete(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.complete(id, userId, role);
  }

  @Patch('admin/orders/:id/refund')
  refund(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.refund(id, userId, role);
  }

  @Patch('admin/orders/:id/refund/approve')
  approveRefund(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.approveRefund(id, userId, role);
  }

  @Patch('admin/orders/:id/refund/reject')
  rejectRefund(
    @Param('id') id: string,
    @Body('note') note: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.rejectRefund(id, note, userId, role);
  }

  @Post('admin/orders/:id/items')
  addServiceItem(
    @Param('id') id: string,
    @Body() dto: AddServiceItemDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.adminOrdersService.addServiceItem(id, dto, userId, role);
  }
}
