import { Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { businessTime } from '#common/domain/business-day.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { AddCampaignDto, CampaignDto } from '../dto/competitor-campaign.dto.js';
import { CompetitorCampaignModel } from '../models/competitor-campaign.model.js';
import { CompetitorModel } from '../models/competitor.model.js';
import { CompetitorsService } from './competitors.service.js';

const toCampaign = (row: CompetitorCampaignModel, competitorName: string): CampaignDto => ({
  id: row.id as number,
  competitor: { id: row.competitorId, name: competitorName },
  title: row.title,
  category: row.category,
  discountPercent: row.discountPercent,
  startsAt: row.startsAt?.toISOString() ?? null,
  endsAt: row.endsAt?.toISOString() ?? null,
  url: row.url,
  source: row.source,
  observedAt: row.observedAt.toISOString(),
});

const noonOf = (day: string | null): Date | null => (day === null ? null : businessTime(day, '12:00'));

@Injectable()
export class CompetitorCampaignsService {
  constructor(private readonly competitors: CompetitorsService) {}

  /** The latest seen first. */
  async list({ page, perPage }: IPageRequest): Promise<IPage<CampaignDto>> {
    const { rows, count: total } = await CompetitorCampaignModel.findAndCountAll({
      order: [
        ['observedAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const competitors = await CompetitorModel.findAll({ where: { id: rows.map((row) => row.competitorId) } });
    const names = new Map(competitors.map(({ id, name }) => [id as number, name]));
    return { items: rows.map((row) => toCampaign(row, names.get(row.competitorId) ?? '')), page, perPage, total };
  }

  async add({ startsOn, endsOn, ...campaign }: AddCampaignDto): Promise<CampaignDto> {
    const competitor = await this.competitors.find(campaign.competitorId);
    if (!competitor)
      throw new InvalidRequestError('This competitor is unknown: add it first.', { reason: 'COMPETITOR_NOT_FOUND' });
    const row = await CompetitorCampaignModel.create({
      ...campaign,
      startsAt: noonOf(startsOn),
      endsAt: noonOf(endsOn),
      source: 'manual',
      observedAt: new Date(),
    });
    return toCampaign(row, competitor.name);
  }

  async remove(id: number): Promise<void> {
    if (!(await CompetitorCampaignModel.destroy({ where: { id } })))
      throw new NotFoundError('The campaign was not found.');
  }
}
