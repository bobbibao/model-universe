import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import type {
  ConversionStatus,
  IConversion,
  IConversionRepository,
  IWaitingConversion,
} from '../../../application/conversions/ports/conversion.repository.interface.js';
import { ConversionEventModel } from './conversion-event.model.js';

@Injectable()
export class SequelizeConversionRepository implements IConversionRepository {
  constructor(@InjectModel(ConversionEventModel) private readonly events: typeof ConversionEventModel) {}

  async add(conversions: readonly IConversion[]): Promise<void> {
    await this.events.bulkCreate(
      conversions.map(({ event, orderId, ...conversion }) => ({
        ...{ ...conversion, orderId, eventId: String(orderId), payload: event },
      })),
      { ignoreDuplicates: true },
    );
  }

  async listWaiting(limit: number): Promise<IWaitingConversion[]> {
    const rows = await this.events.findAll({ where: { status: 'waiting' }, order: [['id', 'ASC']], limit });
    return rows.map(({ id, orderId, platform, status, payload, createdAt }) => ({
      ...{ id: id as number, orderId, platform, status, event: payload, notedAt: createdAt as Date },
    }));
  }

  async settle(id: number, status: ConversionStatus, error?: string): Promise<void> {
    await this.events.update({ status, error: error ?? null }, { where: { id } });
  }
}
