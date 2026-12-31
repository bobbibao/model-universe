import ProductOwnershipService from '../../core/server/services/ProductOwnershipService';
import { ControllerModel } from '../../shared/server/decorators/controllerModel.decorator';
import { Controller } from '../../shared/server/decorators/controller.decorator';
import { Delete, Get, Post, Put } from '../../shared/server/decorators/router.decorator';
import ApiBaseController from './ApiBase.Controller';
import type { Request, Response } from 'express';
import ProductBulkService from '../../core/server/services/ProductBulkService';
import { MAX_PRODUCT_BULK } from '../../shared/product-bulk';
import type ProductService from '../../core/server/services/ProductService';
import { apiProductMessage } from '../../shared/server/utils/ApiLocale';
import HttpError from '../../shared/server/utils/HttpError';
import ConditionStockService from '../../core/server/services/catalog/ConditionStockService';
import StockAdjustmentService from '../../core/server/services/catalog/StockAdjustmentService';
import { parsePagination, toPaginatedPayload } from '../../shared/server/utils/PaginationUtils';
import { toInteger } from '../../shared/server/utils/ValidationUtils';
import SocialOverlayService from '../../core/server/services/catalog/SocialOverlayService';
import CatalogHealthService from '../../core/server/services/CatalogHealthService';

// Product edits re-check the edited products' data at once (admin alerts page), in the background.
const catalogHealth = new CatalogHealthService();
const bodyIds = (body: unknown, key: 'items') =>
  ([] as unknown[])
    .concat((body as Record<string, unknown> | undefined)?.[key] ?? [])
    .map((entry) => toInteger(typeof entry === 'object' && entry ? (entry as { id?: unknown }).id : entry))
    .filter((id): id is number => !!id && id > 0);

const parseId = (value: string): number => {
  const id = toInteger(value);
  if (!id || id <= 0) throw HttpError.notFound('Không tìm thấy sản phẩm.');
  return id;
};

@Controller('/admin/products')
@ControllerModel('ProductModel')
export default class AdminProductController extends ApiBaseController {
  @Post('/:id/verify-ownership')
  async ownership(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      return this.sendSuccess(
        res,
        await new ProductOwnershipService().verify(parseId(req.params.id), req.user.id, req.body || {}),
      );
    } catch (error) {
      return this.handleError(res, error, 'Verify product ownership');
    }
  }
  // The text written on the product's photos when they are posted (price or note, and where it sits on each photo).
  @Get('/:id/social-overlay')
  async socialOverlay(req: Request, res: Response) {
    try {
      return this.sendSuccess(res, await new SocialOverlayService().get(parseId(req.params.id)));
    } catch (error) {
      return this.handleError(res, error, 'Read social overlay');
    }
  }
  @Put('/:id/social-overlay')
  async saveSocialOverlay(req: Request, res: Response) {
    try {
      const saved = await new SocialOverlayService().save(parseId(req.params.id), req.body);
      return this.sendSuccess(res, saved, 'Đã lưu chữ trên ảnh đăng.');
    } catch (error) {
      return this.handleError(res, error, 'Save social overlay');
    }
  }
  // Where the (unsaved) text would go by itself on one photo.
  @Post('/:id/social-overlay/suggest')
  async suggestSocialOverlay(req: Request, res: Response) {
    try {
      return this.sendSuccess(res, await new SocialOverlayService().suggest(parseId(req.params.id), req.body));
    } catch (error) {
      return this.handleError(res, error, 'Suggest social overlay placement');
    }
  }
  // One photo as a post carries it (the saved text drawn on it): a redirect to the drawn copy.
  @Get('/:id/social-image')
  async socialImage(req: Request, res: Response) {
    try {
      const src = typeof req.query.src === 'string' ? req.query.src : '';
      const url = await new SocialOverlayService().previewUrl(parseId(req.params.id), src);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.redirect(302, url);
    } catch (error) {
      return this.handleError(res, error, 'Social overlay preview');
    }
  }
  @Post('/:id/transfer-condition')
  async transferCondition(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      return this.sendSuccess(
        res,
        await new ConditionStockService().transfer(req.user.id, parseId(req.params.id), req.body ?? {}),
      );
    } catch (error) {
      return this.handleError(res, error, 'Transfer condition stock');
    }
  }
  // A stock correction without a receipt or an order (count, damage, loss…), recorded in the stock ledger.
  @Post('/:id/stock-adjustment')
  async adjustStock(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const id = parseId(req.params.id);
      const result = await new StockAdjustmentService().adjust(req.user.id, id, req.body ?? {});
      catalogHealth.recheck([id]);
      return this.sendSuccess(res, result, 'Đã điều chỉnh tồn kho.');
    } catch (error) {
      return this.handleError(res, error, 'Adjust stock');
    }
  }
  @Get('/:id/stock-adjustments')
  async stockAdjustments(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      return res.json(await new StockAdjustmentService().history(parseId(req.params.id)));
    } catch (error) {
      return this.handleError(res, error, 'Stock adjustments');
    }
  }
  @Get('/')
  async getProducts(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      // The list can show the whole catalogue at once, as many as one bulk update takes.
      const { page, perPage, limit, offset } = parsePagination(req, undefined, MAX_PRODUCT_BULK);
      const { rows, count, summary } = await service.listAdmin({
        q: req.query.q as string | undefined,
        groupByModel: req.query.groupByModel === 'true',
        categoryId: toInteger(req.query.categoryId),
        status: req.query.status as string | string[] | undefined,
        stock: ([] as unknown[])
          .concat(req.query.stock ?? [])
          .map((value) => toInteger(value))
          .filter((value): value is number => value !== undefined && value >= 0),
        sortKey: req.query.sort as string | undefined,
        sortDirection: req.query.direction as string | undefined,
        limit,
        offset,
      });
      const result = toPaginatedPayload(rows, count, page, perPage);
      return res.json({ payload: { ...result.payload, summary } });
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's getProducts");
    }
  }

  // Declared before '/:id' so that it is matched first.
  @Get('/stats')
  async getInventoryStats(_: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      return res.json(await service.inventoryStats());
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's getInventoryStats");
    }
  }

  // One stock correction on several products (all or nothing), recorded per product in the stock ledger.
  @Post('/bulk-stock-adjustment')
  async bulkAdjustStock(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      // No server message: the catalog states how many products changed.
      const result = await new StockAdjustmentService().adjustMany(req.user.id, req.body ?? {});
      catalogHealth.recheck(bodyIds(req.body, 'items'));
      return this.sendSuccess(res, result);
    } catch (error) {
      return this.handleError(res, error, 'Bulk adjust stock');
    }
  }

  @Post('/bulk')
  async bulkUpdate(req: Request, res: Response) {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const result = await new ProductBulkService().update(req.user.id, req.body);
      catalogHealth.recheck(bodyIds(req.body, 'items'));
      return this.sendSuccess(res, result);
    } catch (error) {
      return this.handleError(res, error, 'Admin product bulk update');
    }
  }

  @Get('/:id')
  async getProduct(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      return res.json(await service.getAdminById(parseId(req.params.id)));
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's getProduct");
    }
  }

  @Post('/')
  async createProduct(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      const staff = req.user!.role === 'STAFF';
      const product = await service.create(req.body || {}, req.user!.id, { staff });
      if ((product as { id?: number })?.id) catalogHealth.recheck([(product as { id: number }).id]);
      // A staff member's product waits for an admin: say so instead of "created".
      const message = staff ? 'Đã gửi sản phẩm. Sản phẩm chờ quản trị viên duyệt trước khi đăng bán.' : apiProductMessage(req, 'created');
      return this.sendSuccess(res, product, message, 201);
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's createProduct");
    }
  }

  // A new condition option (pre-owned, incomplete, defective, ...) of the main listing :id.
  @Post('/:id/conditions')
  async createConditionOption(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      const option = await service.createConditionOption(parseId(req.params.id), req.body || {}, req.user!.id, {
        staff: req.user!.role === 'STAFF',
      });
      return this.sendSuccess(res, option, apiProductMessage(req, 'created'), 201);
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's createConditionOption");
    }
  }

  @Put('/:id')
  async updateProduct(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      const id = parseId(req.params.id);
      const product = await service.update(id, req.body || {}, req.user!.id, {
        staff: req.user!.role === 'STAFF',
      });
      catalogHealth.recheck([id]);
      return this.sendSuccess(res, product, apiProductMessage(req, 'updated'));
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's updateProduct");
    }
  }

  @Delete('/:id')
  async deleteProduct(req: Request, res: Response) {
    try {
      const service = await this.requireService<ProductService>();
      const id = parseId(req.params.id);
      const { archived } = await service.remove(id);
      catalogHealth.recheck([id]);
      return this.sendSuccess(res, { archived }, apiProductMessage(req, archived ? 'archivedHistory' : 'deleted'));
    } catch (error) {
      return this.handleError(res, error, "AdminProductController's deleteProduct");
    }
  }
}
