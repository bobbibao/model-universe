import { Inject, Injectable } from '@nestjs/common';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { NotificationsFacade } from '../modules/operations/notifications/index.js';

export interface IProblem {
  readonly where: string;
  readonly code: string;
  /** For the owner, in Vietnamese; the same words every time. */
  readonly message: string;
}

/** Problems of the background work that last until somebody or something ends them: each is told once. */
@Injectable()
export class ProblemsService {
  constructor(
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
    private readonly notifications: NotificationsFacade,
  ) {}

  /**
   * The usual way of an alert is an event and two queues, and one of them can be the problem. So this one is saved and
   * sent from here; the event finds it told already.
   */
  async raise({ where, code, message }: IProblem, detail: string): Promise<void> {
    const problem = { source: 'worker' as const, where, code, message };
    const reference = await this.incidents.raise({ ...problem, detail });
    if (reference === null) return;
    await this.notifications.tellIncident({ ...problem, reference, status: null, userId: null });
    await this.notifications.sendDue();
  }

  settle({ where, code, message }: IProblem): Promise<void> {
    return this.incidents.settle({ source: 'worker', where, code, message });
  }
}
