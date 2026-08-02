import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { isHealthy, startHealthServer, BotHealthStatus } from './health-server';

const healthyStatus: BotHealthStatus = {
  botPolling: true,
  notificationWorkerRunning: true,
  cardPostWorkerRunning: true,
  charterPostWorkerRunning: true,
};

function get(port: number, path: string): Promise<{ statusCode: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    http
      .get(`http://127.0.0.1:${port}${path}`, (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            body: raw ? JSON.parse(raw) : undefined,
          });
        });
      })
      .on('error', reject);
  });
}

describe('isHealthy', () => {
  it('is true only when every check is true', () => {
    expect(isHealthy(healthyStatus)).toBe(true);
    expect(isHealthy({ ...healthyStatus, botPolling: false })).toBe(false);
    expect(isHealthy({ ...healthyStatus, notificationWorkerRunning: false })).toBe(false);
    expect(isHealthy({ ...healthyStatus, cardPostWorkerRunning: false })).toBe(false);
    expect(isHealthy({ ...healthyStatus, charterPostWorkerRunning: false })).toBe(false);
  });
});

describe('startHealthServer', () => {
  it('responds 200 with per-check detail when every loop is alive', async () => {
    const server = startHealthServer(() => healthyStatus, 0); // port 0 = OS-assigned free port
    const port = (server.address() as AddressInfo).port;
    try {
      const res = await get(port, '/health');
      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ status: 'ok', checks: healthyStatus });
    } finally {
      server.close();
    }
  });

  it('responds 503 the moment any single loop reports not-running', async () => {
    const status = { ...healthyStatus, cardPostWorkerRunning: false };
    const server = startHealthServer(() => status, 0);
    const port = (server.address() as AddressInfo).port;
    try {
      const res = await get(port, '/health');
      expect(res.statusCode).toBe(503);
      expect(res.body).toEqual({ status: 'error', checks: status });
    } finally {
      server.close();
    }
  });

  it('404s on any path other than /health', async () => {
    const server = startHealthServer(() => healthyStatus, 0);
    const port = (server.address() as AddressInfo).port;
    try {
      const res = await get(port, '/');
      expect(res.statusCode).toBe(404);
    } finally {
      server.close();
    }
  });
});
