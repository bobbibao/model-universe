import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type {
  AnswerTier,
  IAssistantAnswerRepository,
  IAssistantNumbers,
  INewAssistantAnswer,
  ISpeed,
} from '../../../application/assistant/ports/assistant-answer.repository.interface.js';
import type { TurnOutcome } from '../../../domain/assistant/turn-outcome.policy.js';

interface ISpeedRow {
  readonly handoffCount: number;
  readonly correctedCount: number;
  readonly shortenedCount: number;
  readonly firstWord: readonly [number, number] | null;
  readonly total: readonly [number, number] | null;
}
const speedOf = (percentiles: readonly [number, number] | null): ISpeed | null =>
  percentiles && { median: Math.round(percentiles[0]), p95: Math.round(percentiles[1]) };

@Injectable()
export class SequelizeAssistantAnswerRepository implements IAssistantAnswerRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async add(answer: INewAssistantAnswer): Promise<void> {
    await this.sequelize.query(
      `INSERT INTO agent_gateway.assistant_answer
         (answered_at, visitor_key, tier, is_handoff, first_word_ms, total_ms, cost_vnd, number_check, turn_id)
       VALUES (now(), :visitorKey, :tier, :isHandoff, :firstWordMs, :totalMs, :costVnd, :numberCheck, :turnId)`,
      { replacements: { ...answer } },
    );
  }

  async setLastOutcome(visitorKey: string, outcome: TurnOutcome, since: Date): Promise<void> {
    await this.sequelize.query(
      `UPDATE agent_gateway.assistant_answer SET outcome = :outcome
        WHERE id = (SELECT max(id) FROM agent_gateway.assistant_answer WHERE visitor_key = :visitorKey)
          AND outcome IS NULL AND answered_at >= :since`,
      { replacements: { visitorKey, outcome, since } },
    );
  }

  async listUntoldOutcomes(limit: number): Promise<ReadonlyMap<string, TurnOutcome>> {
    const rows = await this.sequelize.query<{ turnId: string; outcome: TurnOutcome }>(
      `SELECT turn_id AS "turnId", outcome FROM agent_gateway.assistant_answer
        WHERE turn_id IS NOT NULL AND outcome IS NOT NULL AND NOT is_outcome_told ORDER BY id LIMIT :limit`,
      { replacements: { limit }, type: QueryTypes.SELECT },
    );
    return new Map(rows.map(({ turnId, outcome }) => [turnId, outcome]));
  }

  async markTold(turnIds: readonly string[]): Promise<void> {
    if (turnIds.length === 0) return;
    await this.sequelize.query(
      'UPDATE agent_gateway.assistant_answer SET is_outcome_told = true WHERE turn_id IN (:turnIds)',
      { replacements: { turnIds: [...turnIds] } },
    );
  }

  async countSince(since: Date): Promise<IAssistantNumbers> {
    const options = { replacements: { since }, type: QueryTypes.SELECT } as const;
    const [tiers, [speed]] = await Promise.all([
      this.sequelize.query<{ tier: AnswerTier; count: number }>(
        `SELECT tier, count(*)::int AS count FROM agent_gateway.assistant_answer
          WHERE answered_at >= :since GROUP BY tier`,
        options,
      ),
      this.sequelize.query<ISpeedRow>(
        `SELECT count(*) FILTER (WHERE is_handoff)::int AS "handoffCount",
                count(*) FILTER (WHERE number_check = 'corrected')::int AS "correctedCount",
                count(*) FILTER (WHERE number_check = 'shortened')::int AS "shortenedCount",
                to_json(percentile_cont(ARRAY[0.5, 0.95]) WITHIN GROUP (ORDER BY first_word_ms)) AS "firstWord",
                to_json(percentile_cont(ARRAY[0.5, 0.95]) WITHIN GROUP (ORDER BY total_ms)) AS "total"
           FROM agent_gateway.assistant_answer WHERE answered_at >= :since AND tier <> 'failed'`,
        options,
      ),
    ]);
    return {
      tiers,
      handoffCount: speed?.handoffCount ?? 0,
      correctedCount: speed?.correctedCount ?? 0,
      shortenedCount: speed?.shortenedCount ?? 0,
      firstWordMs: speedOf(speed?.firstWord ?? null),
      totalMs: speedOf(speed?.total ?? null),
    };
  }

  async removeBefore(moment: Date): Promise<void> {
    await this.sequelize.query('DELETE FROM agent_gateway.assistant_answer WHERE answered_at < :moment', {
      replacements: { moment },
    });
  }
}
