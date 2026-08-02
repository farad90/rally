import http from 'node:http';
import type { Server } from 'node:http';
import { logger } from './logger';

/**
 * Roadmap V2 C9 — the bot has no HTTP server of its own (long-polling
 * Telegram bot + 3 BullMQ workers, see A7's own bot/Dockerfile comment
 * explicitly deferring this) so, unlike api/'s `/health/ready`
 * (A5, checks live dependencies), there's nothing external to probe here
 * — this instead answers "is every one of this process's own long-running
 * loops still actually alive," each one a real, independent failure mode:
 * the grammY long-poll loop can throw and stop polling without crashing
 * the process (bot.catch() only handles per-update errors), and any of
 * the 3 BullMQ Workers can throw during setup or have `.close()` called
 * without the process exiting either. A container orchestrator restarting
 * the whole process the moment any one of these silently dies is far
 * better than a "healthy" container that's quietly stopped doing its job.
 */
export interface BotHealthStatus {
  botPolling: boolean;
  notificationWorkerRunning: boolean;
  cardPostWorkerRunning: boolean;
  charterPostWorkerRunning: boolean;
}

export function isHealthy(status: BotHealthStatus): boolean {
  return Object.values(status).every(Boolean);
}

export function startHealthServer(
  getStatus: () => BotHealthStatus,
  port: number,
): Server {
  const server = http.createServer((req, res) => {
    if (req.url !== '/health') {
      res.writeHead(404);
      res.end();
      return;
    }
    const checks = getStatus();
    const healthy = isHealthy(checks);
    res.writeHead(healthy ? 200 : 503, {
      'Content-Type': 'application/json',
    });
    res.end(JSON.stringify({ status: healthy ? 'ok' : 'error', checks }));
  });

  server.listen(port, () => {
    logger.info({ port }, 'Bot health server listening');
  });

  return server;
}
