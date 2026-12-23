import { Module, type OnModuleInit } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PaymentsFacade, PaymentsModule } from '../payments/index.js';
import { ORDER_REPOSITORY } from './application/ports/order.repository.interface.js';
import { SHOP_RECORDS } from './application/ports/shop-records.interface.js';
import { OrderPayableSource } from './application/services/order.payable-source.js';
import { OrderItemModel } from './infrastructure/persistence/order-item.model.js';
import { OrderModel } from './infrastructure/persistence/order.model.js';
import { SequelizeOrderRepository } from './infrastructure/persistence/sequelize-order.repository.js';
import { SequelizeShopRecords } from './infrastructure/persistence/sequelize-shop.records.js';
import { OrdersFacade } from './orders.facade.js';

@Module({
  imports: [PaymentsModule, SequelizeModule.forFeature([OrderModel, OrderItemModel])],
  providers: [
    { provide: ORDER_REPOSITORY, useClass: SequelizeOrderRepository },
    { provide: SHOP_RECORDS, useClass: SequelizeShopRecords },
    OrderPayableSource,
    OrdersFacade,
  ],
  exports: [OrdersFacade],
})
export class OrdersModule implements OnModuleInit {
  constructor(
    private readonly payments: PaymentsFacade,
    private readonly payable: OrderPayableSource,
  ) {}

  onModuleInit(): void {
    this.payments.registerPayable(this.payable);
  }
}
