import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { AdminContactsController } from './admin-contacts.controller.js';
import { ContactController } from './contact.controller.js';
import { ContactMessageModel } from './contact-message.model.js';
import { ContactsService } from './contacts.service.js';
import { EngagementFacade } from './engagement.facade.js';
import { RestockSubscriptionModel } from './restock-subscription.model.js';
import { RestocksController } from './restocks.controller.js';
import { RestocksService } from './restocks.service.js';
import { WishlistController } from './wishlist.controller.js';
import { WishlistItemModel } from './wishlist-item.model.js';
import { WishlistService } from './wishlist.service.js';

/** What customers do besides buying: wishlist, restock alerts and messages to the shop. */
@Module({
  imports: [
    SequelizeModule.forFeature([WishlistItemModel, RestockSubscriptionModel, ContactMessageModel]),
    ProductsModule,
    PricingModule,
  ],
  controllers: [WishlistController, RestocksController, ContactController, AdminContactsController],
  providers: [WishlistService, RestocksService, ContactsService, EngagementFacade],
  exports: [EngagementFacade],
})
export class EngagementModule {}
