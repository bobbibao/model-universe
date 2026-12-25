import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { incidentReportedEvent } from '#events/audit.events.js';
import { Announcer } from '../services/announcer.js';
import { incidentAlert, type ReportedIncident } from '../messages/incident-message.js';

@DomainEventHandler(incidentReportedEvent)
export class AnnounceIncidentHandler implements IEventHandler<ReportedIncident> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<ReportedIncident>): Promise<void> {
    await this.announcer.announce(id, 'incident', () => Promise.resolve({ alert: incidentAlert(payload) }));
  }
}
