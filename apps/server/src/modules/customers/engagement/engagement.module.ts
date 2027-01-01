import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CategoriesModule } from '../../catalog/categories/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { IdentityModule } from '../identity/index.js';
import { LoyaltyModule } from '../loyalty/index.js';
import { AdminRecommendationsController } from './controllers/admin-recommendations.controller.js';
import { BehaviorService } from './services/behavior.service.js';
import { RecommendationEventModel } from './models/recommendation-event.model.js';
import { RecommendationReportService } from './services/recommendation-report.service.js';
import { RecommendationSettingsService } from './services/recommendation-settings.service.js';
import { RecommendationsController } from './controllers/recommendations.controller.js';
import { RecommendationsService } from './services/recommendations.service.js';
import { AdminContactsController } from './controllers/admin-contacts.controller.js';
import { ContactController } from './controllers/contact.controller.js';
import { ContactMessageModel } from './models/contact-message.model.js';
import { ContactsService } from './services/contacts.service.js';
import { EngagementFacade } from './engagement.facade.js';
import { RestockSubscriptionModel } from './models/restock-subscription.model.js';
import { RestocksController } from './controllers/restocks.controller.js';
import { RestocksService } from './services/restocks.service.js';
import { PublishReviewMediaHandler } from './event-handlers/publish-review-media.handler.js';
import { ReviewListsService } from './services/review-lists.service.js';
import { ReviewModel } from './models/review.model.js';
import { ReviewsController } from './controllers/reviews.controller.js';
import { ReviewsService } from './services/reviews.service.js';
import { WishlistController } from './controllers/wishlist.controller.js';
import { WishlistItemModel } from './models/wishlist-item.model.js';
import { WishlistService } from './services/wishlist.service.js';

/** What customers do besides buying: reviews, recommendations, wishlist, restock alerts and messages to the shop. */
@Module({
  imports: [
    SequelizeModule.forFeature([
      WishlistItemModel,
      RestockSubscriptionModel,
      ContactMessageModel,
      ReviewModel,
      RecommendationEventModel,
    ]),
    ProductsModule,
    PricingModule,
    CategoriesModule,
    MediaModule,
    OrdersModule,
    IdentityModule,
    LoyaltyModule,
  ],
  controllers: [
    RecommendationsController,
    AdminRecommendationsController,
    ReviewsController,
    WishlistController,
    RestocksController,
    ContactController,
    AdminContactsController,
  ],
  providers: [
    BehaviorService,
    RecommendationsService,
    RecommendationSettingsService,
    RecommendationReportService,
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
