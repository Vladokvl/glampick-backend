import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { MockPaymentGateway } from './gateways/mock-payment.gateway';
import { MonobankPaymentGateway } from './gateways/monobank-payment.gateway';
import { WayForPayPaymentGateway } from './gateways/wayforpay-payment.gateway';
import { EventsModule } from '../events/events.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [EventsModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [
    MockPaymentGateway,
    MonobankPaymentGateway,
    WayForPayPaymentGateway,
    PaymentsService,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
