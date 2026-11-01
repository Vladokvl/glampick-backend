import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import {
  EmailOrderDetails,
  getOrderReceivedHtml,
  getOrderConfirmedHtml,
  getOrderCancelledHtml,
  getHostNewBookingHtml,
  getPasswordResetHtml,
} from './templates/email-templates';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly resend: Resend | null = null;
  private readonly fromEmail: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('RESEND_KEY');
    this.fromEmail =
      this.configService.get<string>('RESEND_FROM') ?? 'onboarding@resend.dev';

    if (apiKey && apiKey !== 're_xxxxxxxxx') {
      this.resend = new Resend(apiKey);
      this.logger.log('Resend email service initialized successfully');
    } else {
      this.logger.warn(
        'RESEND_KEY is not configured or is a placeholder. Email sending will be simulated.',
      );
    }
  }

  private async sendEmail(to: string, subject: string, html: string): Promise<boolean> {
    if (!to) {
      this.logger.warn('Recipient email is missing. Skipping email send.');
      return false;
    }

    if (!this.resend) {
      this.logger.log(
        `[Simulated Email] To: ${to} | Subject: "${subject}"`,
      );
      return true;
    }

    try {
      const response = await this.resend.emails.send({
        from: this.fromEmail,
        to,
        subject,
        html,
      });

      if (response.error) {
        this.logger.error(`Resend error sending to ${to}:`, response.error);
        return false;
      }

      this.logger.log(`Email sent successfully to ${to} (ID: ${response.data?.id})`);
      return true;
    } catch (error) {
      this.logger.error(`Exception while sending email to ${to}:`, error);
      return false;
    }
  }

  async sendOrderReceived(order: EmailOrderDetails): Promise<boolean> {
    if (!order.guestEmail) return false;

    const subject = `Заявку прийнято — ${order.locationName} (#${order.id.slice(0, 8)})`;
    const html = getOrderReceivedHtml(order);

    return this.sendEmail(order.guestEmail, subject, html);
  }

  async sendOrderConfirmed(order: EmailOrderDetails): Promise<boolean> {
    if (!order.guestEmail) return false;

    const subject = `Бронювання підтверджено! 🎉 — ${order.locationName} (#${order.id.slice(0, 8)})`;
    const html = getOrderConfirmedHtml(order);

    return this.sendEmail(order.guestEmail, subject, html);
  }

  async sendOrderCancelled(order: EmailOrderDetails): Promise<boolean> {
    if (!order.guestEmail) return false;

    const subject = `Бронювання скасовано — ${order.locationName} (#${order.id.slice(0, 8)})`;
    const html = getOrderCancelledHtml(order);

    return this.sendEmail(order.guestEmail, subject, html);
  }

  async sendHostNewBooking(
    order: EmailOrderDetails,
    hostEmail: string,
  ): Promise<boolean> {
    if (!hostEmail) return false;

    const subject = `Нове бронювання у ${order.locationName} (#${order.id.slice(0, 8)})`;
    const html = getHostNewBookingHtml(order);

    return this.sendEmail(hostEmail, subject, html);
  }

  async sendPasswordReset(
    email: string,
    resetLink: string,
    recipientName?: string,
  ): Promise<boolean> {
    if (!email) return false;

    const subject = 'Відновлення пароля на платформі GlamPick';
    const html = getPasswordResetHtml(resetLink, recipientName);

    return this.sendEmail(email, subject, html);
  }
}
