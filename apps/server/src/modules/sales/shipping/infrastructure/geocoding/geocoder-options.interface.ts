export interface IGeocoderOptions {
  /** Of Openmap.vn; without it Photon answers, which works with OpenStreetMap data and needs no key. */
  readonly openmapKey: string | undefined;
  /** The browser sees this one, so it is limited to the shop's address at Openmap. */
  readonly openmapMapKey: string | undefined;
  readonly photonUrl: string;
}

export const GEOCODER_OPTIONS = Symbol('GEOCODER_OPTIONS');
