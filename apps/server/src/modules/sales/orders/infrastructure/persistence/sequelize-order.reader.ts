import { Injectable } from '@nestjs/common';
import type { IOrderDetails, IOrderReader, IReadOrder } from '../../application/ports/order.reader.interface.js';
import { OrderModel } from './order.model.js';
import { LINES, toOrder } from './to-order.js';

const toDetails = (row: OrderModel): IOrderDetails => ({
  salesChannel: row.salesChannel,
  createdByUserId: row.createdByUserId,
  directSale: row.directSale,
  estimatedShippingFeeVnd: row.estimatedShippingFeeVnd,
  shippingFeePayer: row.shippingFeePayer,
  shippingQuote: row.shippingQuote,
  meeting: row.meeting,
  handoverCode: row.handoverCode,
  freeshipCode: row.freeshipCode,
  benefitSnapshot: row.benefitSnapshot,
  address: row.address,
  ward: row.ward,
  district: row.district,
  city: row.city,
  provinceCode: row.provinceCode,
  districtCode: row.districtCode,
  communeCode: row.communeCode,
  latitude: row.latitude,
  longitude: row.longitude,
  note: row.note,
  updatedAt: row.updatedAt as Date,
});

@Injectable()
export class SequelizeOrderReader implements IOrderReader {
  async read(orderId: number): Promise<IReadOrder | null> {
    const row = await OrderModel.findByPk(orderId, { include: [LINES] });
    return row && { order: toOrder(row), details: toDetails(row) };
  }
}
