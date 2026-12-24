import { Injectable } from '@nestjs/common';
import { RestocksService } from './restocks.service.js';

/** What other modules and the worker may ask of engagement. */
@Injectable()
export class EngagementFacade {
  constructor(private readonly restocks: RestocksService) {}

  /** Tells customers that the goods they waited for are back. */
  announceRestocks(): Promise<void> {
    return this.restocks.announce();
  }
}
