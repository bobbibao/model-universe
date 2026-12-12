import { ControllerModel } from '../../shared/server/decorators/controllerModel.decorator';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Get, Post } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import type { Request, Response } from 'express';
import type ReviewService from '../../core/server/services/ReviewService';
import HttpError from '../../shared/server/utils/HttpError';
import { toInteger } from '../../shared/server/utils/ValidationUtils';

import FileStorageService from '../../core/server/services/FileStorageService';

@Controller('/reviews')
@ControllerModel('ReviewModel')
export default class ReviewController extends ApiBaseController {
  @Post('/upload')
  async uploadMedia(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const storage = new FileStorageService();
      const files = await storage.saveReviewMedia(req, res);
      return this.sendSuccess(res, files, 'Tải tệp đính kèm đánh giá thành công.', 201);
    } catch (error) {
      return this.handleError(res, error, "ReviewController's uploadMedia");
    }
  }

  // Received products the signed-in customer has not reviewed yet (the post-purchase review prompt).
  @Get('/pending')
  async getPending(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const service = await this.requireService<ReviewService>();
      return res.json({ data: await service.pending(req.user.id) });
    } catch (error) {
      return this.handleError(res, error, "ReviewController's getPending");
    }
  }

  // Public: the newest good reviews with their product, for the home page and its structured data.
  @Get('/latest')
  async getLatest(req: Request, res: Response) {
    try {
      const service = await this.requireService<ReviewService>();
      return res.json({ data: await service.latestPublic(toInteger(req.query.limit) || 8) });
    } catch (error) {
      return this.handleError(res, error, "ReviewController's getLatest");
    }
  }

  @Get('/eligibility/:productId')
  async getEligibility(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const service = await this.requireService<ReviewService>();
      return res.json(await service.getEligibility(req.user.id, toInteger(req.params.productId) || 0));
    } catch (error) {
      return this.handleError(res, error, "ReviewController's getEligibility");
    }
  }

  @Post('/')
  async createReview(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const service = await this.requireService<ReviewService>();
      const { review, reward } = await service.create(req.user.id, req.body || {});
      // No toast: the storefront celebrates the points it earned instead.
      return this.sendSuccess(res, { ...review.get({ plain: true }), reward }, undefined, 201);
    } catch (error) {
      return this.handleError(res, error, "ReviewController's createReview");
    }
  }
}
