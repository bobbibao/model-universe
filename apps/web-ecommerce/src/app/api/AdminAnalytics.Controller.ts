import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Get } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import AnalyticsService from '../../core/server/services/AnalyticsService';
import type { Request, Response } from 'express';
import HttpError from '../../shared/server/utils/HttpError';

// The shop's statistics page; money and customers, so the admin only (staff are refused by the staff rules too).
@Controller('/admin/analytics')
export default class AdminAnalyticsController extends ApiBaseController {
  private analytics = new AnalyticsService();

  @Get('/report') async report(req: Request, res: Response) {
    try {
      if (!req.user || req.user.role !== 'ADMIN') throw HttpError.forbidden();
      return res.json(await this.analytics.report(req.query));
    } catch (e) {
      return this.handleError(res, e, 'Analytics report');
    }
  }
}
