import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AdminPoliciesController } from './admin-policies.controller.js';
import { PoliciesFacade } from './policies.facade.js';
import { PoliciesService } from './policies.service.js';
import { PolicyModel } from './policy.model.js';

@Module({
  imports: [SequelizeModule.forFeature([PolicyModel])],
  controllers: [AdminPoliciesController],
  providers: [PoliciesService, PoliciesFacade],
  exports: [PoliciesFacade],
})
export class PoliciesModule {}
