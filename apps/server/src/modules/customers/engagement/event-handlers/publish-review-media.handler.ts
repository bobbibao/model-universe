import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { reviewPostedEvent } from '#events/engagement.events.js';
import { MediaFacade } from '../../../catalog/media/index.js';

type Payload = z.infer<typeof reviewPostedEvent.schema>;

/** Shows the photos and videos of a review to everybody. Copying them again changes nothing. */
@DomainEventHandler(reviewPostedEvent)
export class PublishReviewMediaHandler implements IEventHandler<Payload> {
  constructor(private readonly media: MediaFacade) {}

  async handle({ payload: { reviewId, mediaCount } }: IDomainEvent<Payload>): Promise<void> {
    if (mediaCount > 0) await this.media.publish({ purpose: 'review', recordId: reviewId });
  }
}
