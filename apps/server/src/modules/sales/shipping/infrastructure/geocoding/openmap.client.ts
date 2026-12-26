import { UnavailableError } from '#common/domain/errors.js';
import type { IAddressSuggestion } from '../../application/quotes/ports/geocoder.interface.js';
import { splitAddress } from './address-line.js';
import {
  openmapPlaceSchema,
  openmapPlacesSchema,
  openmapPredictionsSchema,
  type OpenmapResult,
} from './geocoding.schema.js';

const BASE_URL = 'https://mapapis.openmap.vn/v1';
const TIMEOUT_MS = 8000;
const MAX_SUGGESTIONS = 6;

/** Openmap.vn (https://docs.openmap.vn) names the same provinces, districts and wards as the carriers. */
export class OpenmapClient {
  constructor(private readonly apiKey: string) {}

  /** Without positions: `findPlace` has them. */
  async search(text: string, isTwoLevel: boolean): Promise<IAddressSuggestion[]> {
    const { predictions } = openmapPredictionsSchema.parse(
      await this.get('/autocomplete', { input: text }, isTwoLevel),
    );
    return predictions.slice(0, MAX_SUGGESTIONS).map((prediction) => {
      const parts = splitAddress(prediction.description.split(','));
      return {
        ...parts,
        label: prediction.description,
        street: parts.street || (prediction.structured_formatting?.main_text ?? ''),
        latitude: null,
        longitude: null,
        placeId: prediction.place_id,
      };
    });
  }

  async findPlace(placeId: string, isTwoLevel: boolean): Promise<IAddressSuggestion | null> {
    const { result } = openmapPlaceSchema.parse(
      await this.get('/place', { ids: placeId, format: 'google' }, isTwoLevel),
    );
    return result ? toSuggestion(result) : null;
  }

  async locate(
    { latitude, longitude }: { readonly latitude: number; readonly longitude: number },
    isTwoLevel: boolean,
  ): Promise<IAddressSuggestion | null> {
    const { results } = openmapPlacesSchema.parse(
      await this.get('/geocode/reverse', { latlng: `${latitude},${longitude}` }, isTwoLevel),
    );
    return results[0] ? toSuggestion(results[0]) : null;
  }

  private async get(path: string, params: Record<string, string>, isTwoLevel: boolean): Promise<unknown> {
    const query = new URLSearchParams({ ...params, admin_v2: String(isTwoLevel), apikey: this.apiKey });
    try {
      const response = await fetch(`${BASE_URL}${path}?${query.toString()}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Openmap answered ${response.status}.`);
      return await response.json();
    } catch (error) {
      throw new UnavailableError('Address suggestions are not available right now.', { cause: error });
    }
  }
}

const toSuggestion = (result: OpenmapResult): IAddressSuggestion => {
  const parts = splitAddress(
    result.formatted_address?.split(',') ?? result.address_components.map((component) => component.long_name),
  );
  return {
    ...parts,
    label: result.formatted_address ?? result.name ?? parts.street,
    street: parts.street || (result.name ?? ''),
    latitude: result.geometry.location.lat,
    longitude: result.geometry.location.lng,
    placeId: null,
  };
};
