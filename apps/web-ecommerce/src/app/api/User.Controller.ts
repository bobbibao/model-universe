import { ControllerModel } from '../../shared/server/decorators/controllerModel.decorator';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Post, Put } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import type { Request, Response } from 'express';
import type UserService from '../../core/server/services/UserService';
import HttpError from '../../shared/server/utils/HttpError';
import CustomerProfileService from '../../core/server/services/CustomerProfileService';

@Controller('/users')
@ControllerModel('UserModel')
export default class UserController extends ApiBaseController {
  @Put('/me')
  async updateMe(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const service = await this.requireService<UserService>();
      const user = await service.updateProfile(req.user.id, req.body || {});
      return this.sendSuccess(res, user, 'Cập nhật thông tin thành công.');
    } catch (error) {
      return this.handleError(res, error, "UserController's updateMe");
    }
  }

  // The phone and address the customer is typing at checkout, saved before the order is placed (empty fields only).
  @Post('/me/checkout-contact')
  async checkoutContact(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      return res.json(await new CustomerProfileService().learnFromCheckout(req.user.id, req.body || {}));
    } catch (error) {
      return this.handleError(res, error, "UserController's checkoutContact");
    }
  }
}
