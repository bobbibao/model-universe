import { Injectable } from '@nestjs/common';
import type { ISaleReturns } from '../ports/sale-returns.interface.js';

/** Returns know pawned units, so trade-in cannot know returns: they introduce themselves when the server starts. */
@Injectable()
export class SaleReturnsRegistry implements ISaleReturns {
  private source: ISaleReturns | null = null;

  register(source: ISaleReturns): void {
    this.source = source;
  }

  findOfOrder(...request: Parameters<ISaleReturns['findOfOrder']>): ReturnType<ISaleReturns['findOfOrder']> {
    if (!this.source) throw new Error('No module knows the returns of a sale.');
    return this.source.findOfOrder(...request);
  }
}
