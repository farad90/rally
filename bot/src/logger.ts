/**
 * Roadmap V2 B14 — structured logging for the bot process. The api/
 * backend already logs through NestJS's own built-in Logger everywhere
 * (confirmed via grep before starting this task — zero raw console.*
 * calls anywhere in api/src); bot/ has no such framework, so this is a
 * plain pino instance instead. Plain JSON in production (the shape a
 * real log-aggregation pipeline — CloudWatch, Loki, whatever's chosen
 * once there's a real deployment target — actually wants), pretty-
 * printed and colorized in dev via pino-pretty so local development
 * isn't reading raw JSON lines.
 */
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  transport:
    process.env.NODE_ENV === 'production'
      ? undefined
      : { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } },
});
