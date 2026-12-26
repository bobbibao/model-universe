/** An address as the map knows it. The names are matched with the carrier's areas by the page. */
export interface IAddressSuggestion {
  readonly label: string;
  readonly street: string;
  readonly province: string | null;
  readonly district: string | null;
  readonly ward: string | null;
  /** `null` until the suggestion is looked up by its `placeId`. */
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly placeId: string | null;
}

export interface IGeocoder {
  /** The style of the map the page shows; `null` for OpenStreetMap. */
  readonly mapStyleUrl: string | null;
  /** `isTwoLevel`: with the areas of since July 2025. */
  search(
    text: string,
    options: { readonly provinceName: string | null; readonly isTwoLevel: boolean },
  ): Promise<IAddressSuggestion[]>;
  findPlace(placeId: string, isTwoLevel: boolean): Promise<IAddressSuggestion | null>;
  locate(
    position: { readonly latitude: number; readonly longitude: number },
    isTwoLevel: boolean,
  ): Promise<IAddressSuggestion | null>;
}

export const GEOCODER = Symbol('GEOCODER');
