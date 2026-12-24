import type { ICarrierQuote } from '../../domain/carrier-quote.js';
import type { IWarehouse } from '../../domain/delivery-setup.js';

export interface IArea {
  readonly code: string;
  readonly name: string;
}

export interface IParcelRoute {
  readonly from: { readonly provinceName: string; readonly districtName: string };
  readonly to: {
    readonly provinceName: string;
    /** The district, or the ward of an address with two levels. */
    readonly districtName: string;
    readonly isTwoLevel: boolean;
  };
}

/** The carriers of Vietnam behind one API. Never call it inside a transaction. */
export interface ICarrierGateway {
  /** `false` without a key: fees are estimated and addresses are taken as typed. */
  readonly isEnabled: boolean;
  /** `simulate`: waybills get made-up codes and no carrier comes. */
  readonly mode: 'live' | 'simulate';
  /** The areas of before July 2025 have three levels, the current ones two (province and ward). */
  listProvinces(levels: 2 | 3): Promise<readonly IArea[]>;
  listDistricts(provinceCode: string): Promise<readonly IArea[]>;
  listCommunes(
    parent: { readonly districtCode: string } | { readonly provinceCode: string },
  ): Promise<readonly IArea[]>;
  /** What every carrier takes for this parcel; empty when none goes there. */
  quote(
    route: IParcelRoute,
    parcel: { readonly weightGram: number; readonly valueVnd: number },
  ): Promise<ICarrierQuote[]>;
  listWarehouses(): Promise<IWarehouse[]>;
  /** Where the carriers report the state of parcels; `null` when no address is registered. */
  findWebhookUrl(): Promise<string | null>;
  registerWebhook(url: string): Promise<void>;
}

export const CARRIER_GATEWAY = Symbol('CARRIER_GATEWAY');
