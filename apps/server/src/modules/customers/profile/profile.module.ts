import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersModule } from '../../sales/orders/index.js';
import { ReservationsModule } from '../../sales/reservations/index.js';
import { ReturnsModule } from '../../sales/returns/index.js';
import { EngagementModule } from '../engagement/index.js';
import { IdentityModule } from '../identity/index.js';
import { LoyaltyModule } from '../loyalty/index.js';
import { AdminCustomersController } from './controllers/admin-customers.controller.js';
import { AddressModel } from './models/address.model.js';
import { AddressesController } from './controllers/addresses.controller.js';
import { AddressesService } from './services/addresses.service.js';
import { ConsentController } from './controllers/consent.controller.js';
import { ConsentModel } from './models/consent.model.js';
import { ConsentService } from './services/consent.service.js';
import { CustomerPageService } from './services/customer-page.service.js';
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
