import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { AddOrderGiftHandler } from './application/commands/add-order-gift/add-order-gift.handler.js';
import { ChangeGiftStockHandler } from './application/commands/change-gift-stock/change-gift-stock.handler.js';
import { ChangeOrderGiftHandler } from './application/commands/change-order-gift/change-order-gift.handler.js';
import { RemoveOrderGiftHandler } from './application/commands/remove-order-gift/remove-order-gift.handler.js';
import { GIFT_REPOSITORY } from './application/ports/gift.repository.interface.js';
import { ListGiftedProductsHandler } from './application/queries/list-gifted-products/list-gifted-products.handler.js';
import { ListOrderGiftsHandler } from './application/queries/list-order-gifts/list-order-gifts.handler.js';
import { ListProductGiftsHandler } from './application/queries/list-product-gifts/list-product-gifts.handler.js';
import { GiftsFacade } from './gifts.facade.js';
import { GiftModel } from './infrastructure/persistence/gift.model.js';
import { GiftRepository } from './infrastructure/persistence/gift.repository.js';
import { AdminGiftsController } from './presentation/admin/admin-gifts.controller.js';
import { GiftsController } from './presentation/customer/gifts.controller.js';

/** Small things the shop adds to an order for free, with a stock of their own. */
@Module({
  imports: [CqrsModule, PricingModule, ProductsModule, SequelizeModule.forFeature([GiftModel])],
  controllers: [GiftsController, AdminGiftsController],
  providers: [
    { provide: GIFT_REPOSITORY, useClass: GiftRepository },
    AddOrderGiftHandler,
    ChangeOrderGiftHandler,
    ChangeGiftStockHandler,
    RemoveOrderGiftHandler,
    ListOrderGiftsHandler,
    ListProductGiftsHandler,
    ListGiftedProductsHandler,
    GiftsFacade,
  ],
  exports: [GiftsFacade],
})
export class GiftsModule {}
