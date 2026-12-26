import type { ITypicalBox } from '../packing/packing-config.js';

/** May the receiver look at the goods before paying ('1'), also try them ('2'), or not open the parcel ('3')? */
export const VIEW_CONFIGS = ['1', '2', '3'] as const;
export type ViewConfig = (typeof VIEW_CONFIGS)[number];

/** A warehouse of the shop at SuperAI: carriers pick parcels up there. */
export interface IWarehouse {
  readonly code: string;
  readonly name: string;
  readonly phone: string | null;
  readonly address: string;
  readonly communeName: string;
  readonly districtName: string;
  readonly provinceName: string;
  readonly isActive: boolean;
}

/** Where parcels start and how they are handled. Its fields are those of today's setting. */
export interface IShippingOrigin {
  readonly warehouseCode: string;
  readonly warehouseName: string;
  readonly phone: string | null;
  readonly address: string;
  readonly communeName: string;
  readonly districtName: string;
  readonly provinceName: string;
  readonly viewConfig: ViewConfig;
  readonly defaultPackage: Omit<ITypicalBox, 'orientation'>;
  /** Book the carrier as soon as the upfront money of an order is verified. */
  readonly autoCreate: boolean;
}

/** Where customers see and collect their order. */
export interface IShowroom {
  readonly name: string;
  readonly address: string;
  readonly city: string;
  readonly phone: string | null;
  readonly openingHours: string | null;
  readonly directions: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  /** How long the shop needs to prepare a visit. */
  readonly leadHours: number;
}

export const DEFAULT_LEAD_HOURS = 24;

/** Until an admin describes the showroom, customers meet the shop at its warehouse. */
export const showroomAt = ({ address, provinceName, phone }: IShippingOrigin): IShowroom => ({
  name: 'MODEL universe',
  address,
  city: provinceName,
  phone,
  openingHours: null,
  directions: null,
  latitude: null,
  longitude: null,
  leadHours: DEFAULT_LEAD_HOURS,
});
