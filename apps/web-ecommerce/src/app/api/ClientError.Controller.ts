import type { Request, Response } from 'express';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Post } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import SystemIncidentService from '../../core/server/services/SystemIncidentService';

// At most this many reports per visitor (IP) per window; anything above is dropped silently.
const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = 20;
const seen = new Map<string, { since: number; count: number }>();
const allowed = (key: string) => {
  const now = Date.now();
  const entry = seen.get(key);
  if (!entry || now - entry.since > WINDOW_MS) {
    if (seen.size > 5000) seen.clear();
    seen.set(key, { since: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= PER_WINDOW;
};
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

// Public: the storefront reports errors the customer ran into in the browser (a page crash, a failed request, a
// technical message the page refused to show) so the shop is alerted with a reference (SystemIncidentService).
@Controller('/client-errors')
export default class ClientErrorController extends ApiBaseController {
  private incidents = new SystemIncidentService();

  @Post('/')
  async report(req: Request, res: Response) {
    const message = text(req.body?.message, 600);
    const ref = text(req.body?.ref, 12).replace(/[^A-Z0-9]/g, '') || undefined;
    if (message && allowed(req.ip ?? 'unknown'))
      void this.incidents.report(
        {
          source: 'browser',
          where: text(req.body?.page, 300) || 'unknown page',
          message,
          code: text(req.body?.code, 60) || undefined,
          userId: req.user?.id ?? null,
          role: req.user?.role ?? null,
          detail: [text(req.body?.detail, 800), text(req.headers['user-agent'], 200)].filter(Boolean).join('\n'),
        },
        ref,
      );
    res.status(204).end();
  }
}
