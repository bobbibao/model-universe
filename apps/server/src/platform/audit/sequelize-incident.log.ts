import { Inject, Injectable, Logger } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { QueryTypes, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { IIncident, IIncidentLog } from '#common/application/incident-log.interface.js';
import { incidentReportedEvent } from '#events/audit.events.js';
import { fingerprintOf, type IIncidentDetails, newReference, toDetails } from './incident-facts.js';

interface IKnownGroup {
  readonly status: 'open' | 'resolved' | 'ignored';
  readonly wasSeenThisHour: boolean;
}

@Injectable()
export class SequelizeIncidentLog implements IIncidentLog {
  private readonly logger = new Logger(SequelizeIncidentLog.name);

  constructor(
    private readonly sequelize: Sequelize,
    private readonly cls: ClsService,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  report(incident: IIncident, reference = newReference()): string {
    this.save(toDetails(incident), reference).catch((error: unknown) => {
      this.logger.error('An incident was not saved.', { reference }, error);
    });
    return reference;
  }

  async raise(problem: IIncident): Promise<void> {
    if ((await this.statusOf(problem)) !== 'resolved') return;
    await this.save(toDetails(problem), newReference(), true);
  }

  async settle(problem: IIncident): Promise<void> {
    await this.sequelize.query(
      `UPDATE audit.incident_group SET status = 'resolved' WHERE fingerprint = :fingerprint AND status = 'open'`,
      { replacements: { fingerprint: fingerprintOf(toDetails(problem)) } },
    );
  }

  /** One that never happened counts as resolved. */
  private async statusOf(problem: IIncident): Promise<IKnownGroup['status']> {
    const [group] = await this.sequelize.query<Pick<IKnownGroup, 'status'>>(
      'SELECT status FROM audit.incident_group WHERE fingerprint = :fingerprint',
      { replacements: { fingerprint: fingerprintOf(toDetails(problem)) }, type: QueryTypes.SELECT },
    );
    return group?.status ?? 'resolved';
  }

  private async save(details: IIncidentDetails, wantedReference: string, isAlwaysTold = false): Promise<void> {
    const requestId = this.cls.isActive() ? this.cls.getId() : null;
    await this.sequelize.transaction(async (transaction) => {
      const fingerprint = fingerprintOf(details);
      const isWorthAnAlert = (await this.count(fingerprint, transaction)) || isAlwaysTold;
      const reference = await this.unusedReference(wantedReference, transaction);
      if (isWorthAnAlert) {
        const { source, where, message, code, status, userId } = details;
        const event = incidentReportedEvent.of({ reference, source, where, message, code, status, userId });
        await this.events.publish([event], { transaction });
      }
      // Last: everybody who writes the log waits until this transaction ends.
      await this.sequelize.query(
        `INSERT INTO audit.incident (reference_code, fingerprint, request_id, details)
         VALUES (:reference, :fingerprint, :requestId, :details)`,
        { replacements: { reference, fingerprint, requestId, details: JSON.stringify(details) }, transaction },
      );
    });
  }

  /** Adds it to its group. A kind of failure that hits many people is worth one alert an hour, an ignored one none. */
  private async count(fingerprint: string, transaction: Transaction): Promise<boolean> {
    const options = { replacements: { fingerprint }, transaction, type: QueryTypes.SELECT } as const;
    const [added] = await this.sequelize.query<{ id: number }>(
      `INSERT INTO audit.incident_group (fingerprint) VALUES (:fingerprint)
       ON CONFLICT (fingerprint) DO NOTHING RETURNING id`,
      options,
    );
    if (added) return true;
    const [known] = await this.sequelize.query<IKnownGroup>(
      `SELECT status, last_seen_at >= date_trunc('hour', now()) AS "wasSeenThisHour"
         FROM audit.incident_group WHERE fingerprint = :fingerprint FOR UPDATE`,
      options,
    );
    // What was resolved and happens again is open again.
    await this.sequelize.query(
      `UPDATE audit.incident_group
          SET incident_count = incident_count + 1, last_seen_at = greatest(last_seen_at, now()),
              status = CASE status WHEN 'resolved' THEN 'open' ELSE status END
        WHERE fingerprint = :fingerprint`,
      { replacements: { fingerprint }, transaction },
    );
    return known?.status !== 'ignored' && !known?.wasSeenThisHour;
  }

  /** A page chooses its reference itself, and anybody can send one that is taken. */
  private async unusedReference(reference: string, transaction: Transaction): Promise<string> {
    const used = await this.sequelize.query('SELECT 1 FROM audit.incident WHERE reference_code = :reference LIMIT 1', {
      replacements: { reference },
      transaction,
      type: QueryTypes.SELECT,
    });
    return used.length ? newReference() : reference;
  }
}
