import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersModule } from '../../sales/orders/index.js';
import { ReservationsModule } from '../../sales/reservations/index.js';
import { ReturnsModule } from '../../sales/returns/index.js';
import { EngagementModule } from '../engagement/index.js';
import { IdentityModule } from '../identity/index.js';
import { LoyaltyModule } from '../loyalty/index.js';
import { AdminCustomersController } from './admin-customers.controller.js';
import { AddressModel } from './address.model.js';
import { AddressesController } from './addresses.controller.js';
import { AddressesService } from './addresses.service.js';
import { ConsentController } from './consent.controller.js';
import { ConsentModel } from './consent.model.js';
import { ConsentService } from './consent.service.js';
import { CustomerPageService } from './customer-page.service.js';
import { ProfileFacade } from './profile.facade.js';

@Module({
  imports: [
    IdentityModule,
    OrdersModule,
    LoyaltyModule,
    ReservationsModule,
    ReturnsModule,
    EngagementModule,
    SequelizeModule.forFeature([AddressModel, ConsentModel]),
  ],
  controllers: [AdminCustomersController, AddressesController, ConsentController],
  providers: [CustomerPageService, AddressesService, ConsentService, ProfileFacade],
  exports: [ProfileFacade],
})
export class ProfileModule {}
