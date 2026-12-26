import type { IShippingOrigin, IShowroom } from '../../../domain/settings/delivery-setup.js';
import type { ICarton } from '../../../domain/packing/geometry.js';
import type { IPackingConfig } from '../../../domain/packing/packing-config.js';

/** Cartons are never deleted, because waybills name them. */
export interface IStoredCarton extends ICarton {
  readonly isActive: boolean;
}

/** What admins set for the delivery. */
export interface IDeliverySettings {
  findOrigin(): Promise<IShippingOrigin | null>;
  saveOrigin(origin: IShippingOrigin): Promise<void>;
  /** The address of the shop, or its warehouse until somebody describes a showroom. */
  findShowroom(): Promise<IShowroom | null>;
  saveShowroom(showroom: IShowroom): Promise<void>;
  /** With the shop's starting values for everything nobody set. */
  getPacking(): Promise<IPackingConfig>;
  savePacking(config: IPackingConfig): Promise<void>;
  /** From the smallest; the code decides between equal ones. */
  listCartons(): Promise<IStoredCarton[]>;
  /** Adds the carton, or changes the one with this code. */
  saveCarton(carton: IStoredCarton): Promise<void>;
}

export const DELIVERY_SETTINGS = Symbol('DELIVERY_SETTINGS');
