import type { Request, Response } from 'express';
import Logger from '../../shared/server/utils/logger';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Post } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';

const MAX_REPORT = 4000;

// Public: a browser reports that the page did not scroll on a wheel or swipe while it had room to scroll. The report
// holds layout facts only (path, viewport, overflow styles, the element chain under the pointer), never user data.
@Controller('/diagnostics')
export default class ClientDiagnosticsController extends ApiBaseController {
  @Post('/stuck-scroll')
  async stuckScroll(req: Request, res: Response) {
    const report = JSON.stringify(req.body ?? {}).slice(0, MAX_REPORT);
    Logger.WARN(`Stuck page scroll ua=${(req.get('user-agent') || '-').slice(0, 200)} report=${report}`);
    return res.status(204).end();
  }
}
