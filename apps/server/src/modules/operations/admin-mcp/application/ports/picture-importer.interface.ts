import type { IRecordedChange } from '../services/change.recorder.js';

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
}

export const PICTURE_IMPORTER = Symbol('PICTURE_IMPORTER');
