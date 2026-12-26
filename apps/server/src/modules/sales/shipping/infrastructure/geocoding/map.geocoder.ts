import { Inject, Injectable } from '@nestjs/common';
import { slugify } from '@mu/domain';
import { LRUCache } from 'lru-cache';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { IAddressSuggestion, IGeocoder } from '../../application/quotes/ports/geocoder.interface.js';
import { GEOCODER_OPTIONS, type IGeocoderOptions } from './geocoder-options.interface.js';
import { OpenmapClient } from './openmap.client.js';
import { PhotonClient } from './photon.client.js';

const WEEK_MS = 7 * 86_400_000;
const STYLE_URL = 'https://maptiles.openmap.vn/styles/day-v1/style.json';

/** Asks Openmap.vn when the shop has its key, else Photon. Streets hardly change, so answers are kept for a week. */
@Injectable()
export class MapGeocoder implements IGeocoder {
  readonly mapStyleUrl: string | null;
  private readonly openmap: OpenmapClient | null;
  private readonly photon: PhotonClient;
  private readonly kept = new LRUCache<string, IAddressSuggestion[]>({ max: 2000, ttl: WEEK_MS });

  constructor(@Inject(GEOCODER_OPTIONS) { openmapKey, openmapMapKey, photonUrl }: IGeocoderOptions) {
    const mapKey = openmapMapKey ?? openmapKey;
    this.mapStyleUrl = mapKey === undefined ? null : `${STYLE_URL}?apikey=${encodeURIComponent(mapKey)}`;
    this.openmap = openmapKey === undefined ? null : new OpenmapClient(openmapKey);
    this.photon = new PhotonClient(photonUrl);
  }

  search(
    typed: string,
    { provinceName, isTwoLevel }: { readonly provinceName: string | null; readonly isTwoLevel: boolean },
  ): Promise<IAddressSuggestion[]> {
    const text = [typed, provinceName].filter(Boolean).join(', ');
    return this.keep(`search:${isTwoLevel}:${text.toLowerCase()}`, async () =>
      this.openmap
        ? withinProvince(await this.openmap.search(text, isTwoLevel), provinceName)
        : this.photon.search(text),
    );
  }

  async findPlace(placeId: string, isTwoLevel: boolean): Promise<IAddressSuggestion | null> {
    const { openmap } = this;
    if (!openmap) throw new InvalidRequestError('Suggestions of this map have no places to look up.');
    const [place] = await this.keep(`place:${isTwoLevel}:${placeId}`, async () => {
      const found = await openmap.findPlace(placeId, isTwoLevel);
      return found ? [found] : [];
    });
    return place ?? null;
  }

  async locate(
    position: { readonly latitude: number; readonly longitude: number },
    isTwoLevel: boolean,
  ): Promise<IAddressSuggestion | null> {
    const key = `locate:${isTwoLevel}:${position.latitude.toFixed(5)},${position.longitude.toFixed(5)}`;
    const [place] = await this.keep(key, async () => {
      if (!this.openmap) return this.photon.locate(position);
      const found = await this.openmap.locate(position, isTwoLevel);
      return found ? [found] : [];
    });
    // The pin stays where the customer put it; only the names come from the map.
    return place ? { ...place, ...position } : null;
  }

  private async keep(key: string, ask: () => Promise<IAddressSuggestion[]>): Promise<IAddressSuggestion[]> {
    const known = this.kept.get(key);
    if (known) return known;
    const found = await ask();
    this.kept.set(key, found);
    return found;
  }
}

const plainProvince = (name: string): string => slugify(name).replace(/^(thanh-pho|tinh)-/, '');

/** Openmap fills its answer with places elsewhere in the country and names one street of a ward several times. */
const withinProvince = (
  suggestions: readonly IAddressSuggestion[],
  provinceName: string | null,
): IAddressSuggestion[] => {
  const wanted = suggestions.filter(
    ({ street, province }) =>
      street !== '' && (!provinceName || (province && plainProvince(province) === plainProvince(provinceName))),
  );
  return [
    ...new Map(wanted.toReversed().map((row) => [`${slugify(row.street)}|${slugify(row.ward ?? '')}`, row])).values(),
  ].toReversed();
};
