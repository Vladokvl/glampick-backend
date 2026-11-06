import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';

export interface SlotEventPayload {
  locationId: string;
  orderId?: string;
  accommodationId?: string;
  serviceId?: string;
  dates?: string[];
  startTime?: string;
  endTime?: string;
  expiresAt?: Date | null;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/events',
})
export class EventsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(EventsGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('joinLocation')
  handleJoinLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody() locationId: string,
  ) {
    if (!locationId) return;
    const room = `location_${locationId}`;
    client.join(room);
    this.logger.log(`Client ${client.id} joined room ${room}`);
    return { event: 'joinedLocation', data: { locationId } };
  }

  @SubscribeMessage('leaveLocation')
  handleLeaveLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody() locationId: string,
  ) {
    if (!locationId) return;
    const room = `location_${locationId}`;
    client.leave(room);
    this.logger.log(`Client ${client.id} left room ${room}`);
    return { event: 'leftLocation', data: { locationId } };
  }

  /**
   * Broadcast that slots/dates are currently on hold (checkout in progress)
   */
  notifySlotHold(payload: SlotEventPayload) {
    const room = `location_${payload.locationId}`;
    // Strip orderId from public broadcast to prevent payment hijacking
    const { orderId, ...safePayload } = payload;
    this.server?.to(room)?.emit('slot:hold', safePayload);
  }

  /**
   * Broadcast that slots/dates are released (cancelled or timed out)
   */
  notifySlotRelease(payload: SlotEventPayload) {
    const room = `location_${payload.locationId}`;
    const { orderId, ...safePayload } = payload;
    this.server?.to(room)?.emit('slot:release', safePayload);
  }

  /**
   * Broadcast that slots/dates are officially confirmed / booked
   */
  notifySlotBooked(payload: SlotEventPayload) {
    const room = `location_${payload.locationId}`;
    const { orderId, ...safePayload } = payload;
    this.server?.to(room)?.emit('slot:booked', safePayload);
  }
}
