import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { IdentityModule } from '../identity/index.js';
import { LoyaltyModule } from '../loyalty/index.js';
import { AdminContactsController } from './admin-contacts.controller.js';
import { ContactController } from './contact.controller.js';
import { ContactMessageModel } from './contact-message.model.js';
import { ContactsService } from './contacts.service.js';
import { EngagementFacade } from './engagement.facade.js';
import { RestockSubscriptionModel } from './restock-subscription.model.js';
import { RestocksController } from './restocks.controller.js';
import { RestocksService } from './restocks.service.js';
import { PublishReviewMediaHandler } from './publish-review-media.handler.js';
import { ReviewListsService } from './review-lists.service.js';
import { ReviewModel } from './review.model.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';
import { WishlistController } from './wishlist.controller.js';
import { WishlistItemModel } from './wishlist-item.model.js';
import { WishlistService } from './wishlist.service.js';

/** What customers do besides buying: reviews, wishlist, restock alerts and messages to the shop. */
@Module({
  imports: [
    SequelizeModule.forFeature([WishlistItemModel, RestockSubscriptionModel, ContactMessageModel, ReviewModel]),
    ProductsModule,
    PricingModule,
    MediaModule,
    OrdersModule,
    IdentityModule,
    LoyaltyModule,
  ],
  controllers: [ReviewsController, WishlistController, RestocksController, ContactController, AdminContactsController],
  providers: [
    ReviewsService,
    ReviewListsService,
    PublishReviewMediaHandler,
    WishlistService,
    RestocksService,
    ContactsService,
    EngagementFacade,
  ],
  exports: [EngagementFacade],
})
export class EngagementModule {}
