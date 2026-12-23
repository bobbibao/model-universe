import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AddressModel } from './address.model.js';
import { AddressesController } from './addresses.controller.js';
import { AddressesService } from './addresses.service.js';
import { ConsentController } from './consent.controller.js';
import { ConsentModel } from './consent.model.js';
import { ConsentService } from './consent.service.js';
import { ProfileFacade } from './profile.facade.js';

@Module({
  imports: [SequelizeModule.forFeature([AddressModel, ConsentModel])],
  controllers: [AddressesController, ConsentController],
  providers: [AddressesService, ConsentService, ProfileFacade],
  exports: [ProfileFacade],
})
export class ProfileModule {}
