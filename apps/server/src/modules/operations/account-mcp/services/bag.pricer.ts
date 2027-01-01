import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { OperationCatalogue, OperationRunner } from '../../api-bridge/index.js';
import type { IApplicationAtWork } from '../../connections/index.js';
import {
  addressesSchema,
  type Bag,
  deliverySchema,
  quoteSchema,
  type SavedAddress,
  vouchersSchema,
} from './bag.schema.js';

type Quote = z.output<typeof quoteSchema>;

export interface IPricedBag {
  readonly quote: Quote;
  /** Where a carrier brings the goods; `null` for a visit at the shop, or while nobody chose. */
  readonly address: SavedAddress | null;
  readonly delivery: z.output<typeof deliverySchema> | null;
  /** The codes the person has, and why one does not fit. */
  readonly vouchers: z.output<typeof vouchersSchema>['options'];
  /** What the site shows as the total, and what the person says yes to. */
  readonly shownTotalVnd: number;
  /** What an order with a deposit asks for now. */
  readonly depositVnd: number;
}

/** Asks what a bag costs, one question after the other like the page of the checkout. Every amount is the shop's. */
@Injectable()
export class BagPricer {
  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
  ) {}

  addresses(by: IApplicationAtWork): Promise<SavedAddress[]> {
    return this.ask('Addresses.list', {}, addressesSchema, by);
  }

  async price(bag: Bag, by: IApplicationAtWork): Promise<IPricedBag> {
    const { items, addressId, visit, couponCode, freeshipCode } = bag;
    if (addressId !== undefined && visit)
      throw new InvalidRequestError('A carrier brings the goods, or the person fetches them: give one of the two.');
    const address = addressId === undefined ? null : await this.findAddress(addressId, by);
    const delivery =
      address && (await this.ask('Cart.delivery', { items, address: address.delivery }, deliverySchema, by));
    const shippingFeeVnd = delivery?.feeVnd ?? 0;
    const typed = [couponCode, freeshipCode].filter((code) => code !== undefined);
    const { options, bestCode, bestFreeshipCode } = await this.ask(
      'Vouchers.compare',
      { items, codes: typed, shippingFeeVnd },
      vouchersSchema,
      by,
    );
    // Like on the site, a code that does not fit gives way to the best one; the list says why.
    const fitting = (code: string | undefined, best: string | null): string | null => {
      const isRefused = options.some((option) => option.refusal !== null && option.code === code?.toUpperCase());
      return code === undefined || isRefused ? best : code;
    };
    const asked = {
      ...{ items, shippingFeeVnd, isCourierDelivery: address !== null },
      couponCode: fitting(couponCode, bestCode),
      freeshipCode: address && fitting(freeshipCode, bestFreeshipCode),
    };
    const quote = await this.ask('Cart.quote', asked, quoteSchema, by);
    const shownTotalVnd = quote.totalVnd + shippingFeeVnd - quote.shippingDiscountVnd;
    const depositVnd = Math.min(quote.depositVnd, shownTotalVnd);
    return { quote, address, delivery, vouchers: options, shownTotalVnd, depositVnd };
  }

  private async findAddress(id: number, by: IApplicationAtWork): Promise<SavedAddress> {
    const address = (await this.addresses(by)).find((saved) => saved.id === id);
    if (!address) throw new NotFoundError('The person has no such address. price_cart lists the ones they have.');
    if (!address.delivery)
      throw new InvalidRequestError(
        'This address has no ward yet. The person chooses it in their account on the site.',
      );
    return address;
  }

  private async ask<T extends z.ZodType>(
    id: string,
    input: Readonly<Record<string, unknown>>,
    schema: T,
    by: IApplicationAtWork,
  ): Promise<z.output<T>> {
    return schema.parse(await this.runner.look(this.catalogue.get(id, by.audience), input, by));
  }
}
