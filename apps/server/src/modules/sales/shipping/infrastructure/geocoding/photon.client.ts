import { UnavailableError } from '#common/domain/errors.js';
import type { IAddressSuggestion } from '../../application/quotes/ports/geocoder.interface.js';
import { photonSchema, type PhotonFeature } from './geocoding.schema.js';

const TIMEOUT_MS = 8000;
const PAUSE_MS = 1000;
/** Of Vietnam: the search stays inside it. */
const BOUNDING_BOX = '102,8,110,24';
const MAX_SUGGESTIONS = '6';

/** Photon (https://photon.komoot.io) searches OpenStreetMap data. It is free, so it gets one request in a second. */
export class PhotonClient {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly baseUrl: string) {}

  search(text: string): Promise<IAddressSuggestion[]> {
    return this.inTurn('/api/', { q: text, limit: MAX_SUGGESTIONS, bbox: BOUNDING_BOX });
  }

  locate({ latitude, longitude }: { readonly latitude: number; readonly longitude: number }) {
    return this.inTurn('/reverse', { lat: String(latitude), lon: String(longitude), limit: '1' });
  }

  private inTurn(path: string, params: Record<string, string>): Promise<IAddressSuggestion[]> {
    const answer = this.queue.then(() => this.get(path, params));
    this.queue = Promise.allSettled([answer]).then(() => new Promise((resolve) => setTimeout(resolve, PAUSE_MS)));
    return answer;
  }

  private async get(path: string, params: Record<string, string>): Promise<IAddressSuggestion[]> {
    try {
      const response = await fetch(`${this.baseUrl}${path}?${new URLSearchParams(params).toString()}`, {
        headers: { 'User-Agent': 'address-suggestions/1.0' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Photon answered ${response.status}.`);
      return photonSchema.parse(await response.json()).features.map(toSuggestion);
    } catch (error) {
      throw new UnavailableError('Address suggestions are not available right now.', { cause: error });
    }
  }
}

const toSuggestion = ({ properties: place, geometry }: PhotonFeature): IAddressSuggestion => {
  const [longitude, latitude] = geometry.coordinates;
  const street = [place.housenumber, place.street].filter(Boolean).join(' ') || (place.name ?? '');
  const name = place.name === street ? undefined : place.name;
  return {
    label: [name, street, place.locality, place.district, place.city ?? place.state].filter(Boolean).join(', '),
    street,
    province: place.state ?? place.city ?? null,
    district: place.county ?? place.city ?? null,
    ward: place.district ?? place.locality ?? null,
    latitude,
    longitude,
    placeId: null,
  };
};
