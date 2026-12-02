import type { Request, Response } from 'express';
import { Op } from 'sequelize';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Get } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import AdminAlertModel from '../../core/server/database/client/models/AdminAlert.Model';
import { TELEGRAM_KINDS } from '../../core/server/services/NotificationDispatchService';
import { toInteger } from '../../shared/server/utils/ValidationUtils';

// Live order alerts for the admin (owner request 2026-12-02): the same new-order, waiting-for-confirmation and
// cancellation alerts the Telegram group gets, read by the admin every few seconds after the last one it showed.
// Without `?after=` it answers only the newest id, so opening the admin never replays old alerts.
@Controller('/admin/live-alerts')
export default class AdminLiveAlertsController extends ApiBaseController {
  @Get('/')
  async list(req: Request, res: Response) {
    try {
      if (req.query.after === undefined) {
        const latest = await AdminAlertModel.max<number, AdminAlertModel>('id');
        return res.json({ latestId: latest || 0, alerts: [] });
      }
      const after = Math.max(0, toInteger(req.query.after) || 0);
      // The newest id first, then the alerts up to it: one created meanwhile is read next time, never skipped.
      const newest = (await AdminAlertModel.max<number, AdminAlertModel>('id')) || 0;
      const alerts = await AdminAlertModel.findAll({
        where: { id: { [Op.gt]: after, [Op.lte]: newest }, kind: { [Op.in]: TELEGRAM_KINDS } },
        attributes: ['id', 'kind', 'orderId', 'title', 'content', 'createdAt'],
        order: [['id', 'ASC']],
        limit: 20,
      });
      const latest = alerts.length ? alerts[alerts.length - 1].id : after;
      return res.json({
        // A full page may have more after it: continue from its last alert, else from the newest of any kind.
        latestId: alerts.length === 20 ? latest : Math.max(newest, after),
        alerts: alerts.map((alert) => ({
          id: alert.id,
          kind: alert.kind,
          orderId: alert.orderId,
          title: alert.title,
          // The first line of the alert (who and how much), without the admin link.
          summary: alert.content.split('\n').find((line) => line && !line.startsWith('Xem đơn:')) ?? '',
          createdAt: alert.createdAt,
        })),
      });
    } catch (error) {
      return this.handleError(res, error, 'Live alerts');
    }
  }
}
