import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket as BaseSocket } from 'socket.io';
import { JwtAccessPayload } from '../auth/session.service';

interface SocketData {
  userId: string;
}
type Socket = BaseSocket<
  Record<string, never>,
  Record<string, never>,
  Record<string, never>,
  SocketData
>;

/**
 * Roadmap V2 B12 — real-time delivery for chat messages and notifications,
 * replacing the previous poll/refetch-only model. Deliberately the
 * simplest room topology that's still correct: every authenticated socket
 * joins exactly ONE room, `user:<userId>` — no per-conversation rooms, no
 * client-driven join/leave events to get out of sync. Any event aimed at a
 * user (a new message in any of their conversations, a new notification)
 * goes through `emitToUser`. This sidesteps a real correctness wrinkle
 * `MessagesService.listMessages`'s wire mapping already has to handle
 * (score sets are reshaped {you, opp} relative to the VIEWER) — with one
 * room per user, each recipient gets their own already-viewer-relative
 * payload, never a shared one two different viewers would need to
 * interpret differently.
 *
 * Auth mirrors JwtStrategy exactly (same JWT_ACCESS_SECRET, same
 * JwtAccessPayload shape) but can't reuse the HTTP Passport strategy
 * directly — socket.io's handshake isn't an Express request Passport can
 * middleware into the way JwtAuthGuard does. A connection with no/invalid
 * token is disconnected immediately, never left half-authenticated.
 */
@Injectable()
@WebSocketGateway({ cors: { origin: '*' } })
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (typeof client.handshake.query?.token === 'string'
        ? client.handshake.query.token
        : undefined);
    if (!token) {
      client.disconnect(true);
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync<JwtAccessPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      client.data.userId = payload.sub;
      await client.join(this.userRoom(payload.sub));
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(): void {
    // Socket.IO leaves every room automatically on disconnect — nothing to
    // clean up ourselves (no server-side presence/session state is kept).
  }

  private userRoom(userId: string): string {
    return `user:${userId}`;
  }

  /** Best-effort, fire-and-forget by design (same convention as
   *  PushNotifier/TelegramNotifier) — a disconnected/absent client is a
   *  normal, silent no-op, not an error; the REST endpoints remain the
   *  source of truth a client can always fall back to on reconnect. */
  emitToUser(userId: string, event: string, payload: unknown): void {
    if (!this.server) {
      this.logger.debug(
        `emitToUser("${event}") called before gateway init — dropped`,
      );
      return;
    }
    this.server.to(this.userRoom(userId)).emit(event, payload);
  }
}
