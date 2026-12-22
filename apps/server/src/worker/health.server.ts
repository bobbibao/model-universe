import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../platform/config/env.schema.js';
import { ReadinessService } from '../platform/health/readiness.service.js';

/** The worker's only port: `/health/live` and `/health/ready`, no API route. */
@Injectable()
export class HealthServer implements OnApplicationBootstrap, OnApplicationShutdown {
  private server: Server | undefined;

  constructor(
    private readonly readiness: ReadinessService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const server = createServer((request, response) => void this.answer(request.url, response));
    server.listen(this.config.get('WORKER_HEALTH_PORT', { infer: true }));
    await once(server, 'listening');
    this.server = server;
  }

  onApplicationShutdown(): void {
    this.server?.close();
    this.server?.closeAllConnections();
  }

  private async answer(path: string | undefined, response: ServerResponse): Promise<void> {
    response.statusCode = await this.statusOf(path);
    response.end();
  }

  private async statusOf(path: string | undefined): Promise<number> {
    if (path === '/health/live') return 200;
    if (path !== '/health/ready') return 404;
    return this.readiness.assertReady().then(
      () => 200,
      () => 503,
    );
  }
}
