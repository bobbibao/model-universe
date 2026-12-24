import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { IDeliveryAddress } from '@mu/domain';
import { BookReadyOrdersCommand } from './application/commands/book-ready-orders/book-ready-orders.command.js';
import { SyncShipmentsCommand } from './application/commands/sync-shipments/sync-shipments.command.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from './application/ports/delivery-settings.interface.js';
import { type IShippingOptions, SHIPPING_OPTIONS } from './application/ports/shipping-options.interface.js';
import { AddressChecker } from './application/services/address.checker.js';
import { type IPackItem, PackagePlanner } from './application/services/package.planner.js';
import type { IShippingQuote } from './domain/carrier-quote.js';
import type { IShowroom } from './domain/delivery-setup.js';

/** What other modules may ask of the delivery. Most calls ask the carriers: never make them in a transaction. */
@Injectable()
export class ShippingFacade {
  constructor(
    @Inject(SHIPPING_OPTIONS) private readonly options: IShippingOptions,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    private readonly addresses: AddressChecker,
    private readonly planner: PackagePlanner,
    private readonly commandBus: CommandBus,
  ) {}

  /** The most a courier collects. */
  get codLimitVnd(): number {
    return this.options.codLimitVnd;
  }

  /** Where customers collect orders; `null` while the shop has not set it. */
  findShowroom(): Promise<IShowroom | null> {
    return this.settings.findShowroom();
  }

  /** The address with the names of the carrier's areas; throws when the carrier does not know them. */
  confirmAddress(address: IDeliveryAddress): Promise<IDeliveryAddress> {
    return this.addresses.confirm(address);
  }

  /** The cheapest carrier and way to pack these goods; throws when no carrier takes them. */
  async quote(items: readonly IPackItem[], address: IDeliveryAddress): Promise<IShippingQuote> {
    const { quote } = await this.planner.plan(items, address);
    return quote;
  }

  /** The minute job: waybills for the orders that are ready, when the admin wants that. */
  bookReadyOrders(): Promise<void> {
    return this.commandBus.execute(new BookReadyOrdersCommand());
  }

  /** The minute job: where the parcels are whose carrier did not call. */
  syncShipments(): Promise<void> {
    return this.commandBus.execute(new SyncShipmentsCommand());
  }
}
