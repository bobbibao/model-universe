import type { ICarrierQuote } from '../../../domain/quotes/carrier-quote.js';
import type { IWarehouse, ViewConfig } from '../../../domain/settings/delivery-setup.js';
import type { IBooking, ICarrierReport, IShipmentRecipient } from '../../../domain/shipments/shipment.entity.js';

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

export interface IWaybillRequest {
  readonly requestKey: string;
  /** Where the courier picks the parcel up; a simulated waybill needs none. */
  readonly warehouseCode: string | null;
  readonly viewConfig: ViewConfig;
  readonly carrierId: number | null;
  readonly carrierName: string | null;
  readonly recipient: IShipmentRecipient;
  readonly isTwoLevel: boolean;
  readonly codAmountVnd: number;
  readonly declaredValueVnd: number;
  readonly weightGram: number;
  /** What the shop expects to pay; the carrier has the last word. */
  readonly expectedFeeVnd: number;
  readonly shopCode: string;
  readonly note: string;
  readonly products: readonly {
    readonly sku: string;
    readonly name: string;
    readonly priceVnd: number;
    readonly quantity: number;
  }[];
}

/** A change the carrier tells the shop about by itself. */
export interface ICarrierNotice {
  readonly trackingNumber: string;
  readonly report: ICarrierReport;
  readonly reason: string | null;
  /** What the carrier weighed, when it says so. */
  readonly weightGram: number | null;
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
  /**
   * Makes a waybill, or a made-up one in the mode `simulate`. It is never sent twice: a `ConflictError` means the
   * carrier refused it, any other error that nobody knows.
   */
  book(request: IWaybillRequest): Promise<IBooking>;
  cancel(trackingNumber: string): Promise<void>;
  /** The address of a page with the carriers' own labels of these waybills, ready to print. */
  findLabelsUrl(trackingNumbers: readonly string[]): Promise<string>;
  track(trackingNumber: string): Promise<ICarrierReport>;
  /** `null` for a call about anything but the status of a parcel. */
  readNotice(body: unknown): ICarrierNotice | null;
  listWarehouses(): Promise<IWarehouse[]>;
  /** Where the carriers report the state of parcels; `null` when no address is registered. */
  findWebhookUrl(): Promise<string | null>;
  registerWebhook(url: string): Promise<void>;
}

export const CARRIER_GATEWAY = Symbol('CARRIER_GATEWAY');
