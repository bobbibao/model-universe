import type { IRecordedChange } from '../services/change.recorder.js';

/** A picture in the shop that no product shows yet. */
export interface IStoredPicture {
  readonly url: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  /** In pixels, the right side up. */
  readonly width: number;
  readonly height: number;
}

export interface IPictureImporter {
  /**
   * Brings pictures from the web into the shop, prepared like an upload. Gives `change` their addresses in the shop, in
   * the same order, and takes away what was stored when nothing changed. `shown`: pictures of the product already; those
   * and the ones of the shop stay where they are.
   */
  bringFor(
    asked: { readonly addresses: readonly string[]; readonly shown?: readonly string[] },
    change: (urls: readonly string[]) => Promise<IRecordedChange>,
  ): Promise<IRecordedChange>;
  /** Stores files somebody attached in an application, in the same order; none of them when one is refused. */
  bringFiles(links: readonly string[]): Promise<IStoredPicture[]>;
  /** As products keep it: a file of the site itself without the host the tools put in front. */
  ownAddress(address: string): string;
}

export const PICTURE_IMPORTER = Symbol('PICTURE_IMPORTER');
