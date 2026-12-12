import { SLUG_PATTERN, UUID_PATTERN } from '../../shared/slug';
import { ControllerModel } from '../../shared/server/decorators/controllerModel.decorator';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Get } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import type { Request, Response } from 'express';
import type ProductService from '../../core/server/services/ProductService';
import HttpError from '../../shared/server/utils/HttpError';
import { parseFilterChoices } from '../../core/server/services/catalog/ProductFilterInput';
import { parsePagination, toPaginatedPayload } from '../../shared/server/utils/PaginationUtils';
import { toInteger } from '../../shared/server/utils/ValidationUtils';

const DEFAULT_PAGE_SIZE = 12;
const DEFAULT_REVIEW_PAGE_SIZE = 3;

const parseId = (value: string): number => {
  const id = toInteger(value);
  if (!id || id <= 0) throw HttpError.notFound('Không tìm thấy sản phẩm.');
  return id;
};
// A product page key: the integer id (older links), the public UUID or the SEO slug.
const parseKey = (value: string): number | string => {
  if (/^\d+$/.test(value)) return parseId(value);
  if (UUID_PATTERN.test(value) || (SLUG_PATTERN.test(value) && value.length <= 120)) return value;
  throw HttpError.notFound('Không tìm thấy sản phẩm.');
};

@Controller('/products')
@ControllerModel('ProductModel')
export default class ProductController extends ApiBaseController {
  @Get('/')
  async getProducts(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      const { page, perPage, limit, offset } = parsePagination(req, DEFAULT_PAGE_SIZE);
      const { rows, count } = await service.listPublic({
        scale: parseFilterChoices(req.query.scale),
        condition: parseFilterChoices(req.query.condition),
        itemTypeKey: parseFilterChoices(req.query.itemTypeKey),
        conditionNodeIds: parseFilterChoices(req.query.conditionNodeIds).map(Number),
        assemblyState: parseFilterChoices(req.query.assemblyState),
        q: req.query.q as string | undefined,
        category: req.query.category as string | undefined,
        brand: parseFilterChoices(req.query.brand),
        minPrice: toInteger(req.query.minPrice),
        maxPrice: toInteger(req.query.maxPrice),
        inStock: req.query.inStock === 'true',
        featured: req.query.featured === 'true',
        channel: req.query.channel as string | undefined,
        sort: req.query.sort as string | undefined,
        limit,
        offset,
      });
      return res.json(toPaginatedPayload(rows, count, page, perPage));
    } catch (error) {
      return this.handleError(res, error, "ProductController's getProducts");
    }
  }

  // Declared before '/:id' so that it is matched first.
  @Get('/filters')
  async getFilterOptions(_: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      return res.json(await service.getFilterOptions());
    } catch (error) {
      return this.handleError(res, error, "ProductController's getFilterOptions");
    }
  }

  // Public: the newest good buyer reviews with their model (the home page's buyer voices).
  @Get('/reviews/latest')
  async getLatestReviews(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      return res.json({ data: await service.latestReviews(Number(req.query.limit) || 8) });
    } catch (error) {
      return this.handleError(res, error, "ProductController's getLatestReviews");
    }
  }

  @Get('/:id')
  async getProduct(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      return res.json(await service.getPublicById(parseKey(req.params.id)));
    } catch (error) {
      return this.handleError(res, error, "ProductController's getProduct");
    }
  }

  @Get('/:id/recommendations')
  async getRecommendations(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      return res.json(await service.getRecommendations(parseKey(req.params.id)));
    } catch (error) {
      return this.handleError(res, error, "ProductController's getRecommendations");
    }
  }

  @Get('/:id/reviews')
  async getReviews(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      const { page, perPage, limit, offset } = parsePagination(req, DEFAULT_REVIEW_PAGE_SIZE);
      const { rows, count } = await service.getReviews(parseId(req.params.id), limit, offset);
      return res.json(toPaginatedPayload(rows, count, page, perPage));
    } catch (error) {
      return this.handleError(res, error, "ProductController's getReviews");
    }
  }
}
