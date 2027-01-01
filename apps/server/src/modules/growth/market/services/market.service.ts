import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { businessDay } from '#common/domain/business-day.js';
import { MarketEventModel } from '../models/market-event.model.js';
import type { MarketEventDto, MarketSourceDto } from '../dto/market.dto.js';
import { MarketSourceModel } from '../models/market-source.model.js';

@Injectable()
export class MarketService {
  /** Not over yet, the soonest first. */
  async listEvents(): Promise<MarketEventDto[]> {
    const rows = await MarketEventModel.findAll({
      where: { endsOn: { [Op.gte]: businessDay(new Date()) } },
      order: [
        ['startsOn', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(({ id, code, name, startsOn, endsOn, leadDays, categories }) => ({
      id: id as number,
      code,
      name,
      startsOn,
      endsOn,
      leadDays,
      categories,
    }));
  }

  async listSources(): Promise<MarketSourceDto[]> {
    const rows = await MarketSourceModel.findAll({ order: [['name', 'ASC']] });
    return rows.map(({ name, status, detail, lastRunAt, lastSuccessAt }) => ({
      name,
      status,
      detail,
      lastRunAt: lastRunAt?.toISOString() ?? null,
      lastSuccessAt: lastSuccessAt?.toISOString() ?? null,
    }));
  }
}
