import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { QueueModule } from '../queue/queue.module.js';
import { ReadinessService } from './readiness.service.js';

@Module({ imports: [TerminusModule, QueueModule], providers: [ReadinessService], exports: [ReadinessService] })
export class ReadinessModule {}
