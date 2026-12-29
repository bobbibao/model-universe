/** What an application did, or proposed, with a product. */
export type ChangeKind = 'add' | 'edit' | 'propose_price' | 'propose_stock' | 'undo';

/** The facts that changed, such as `{ name: 'MG Zeta' }`. */
export type Facts = Readonly<Record<string, unknown>>;

export interface INewProductChange {
  readonly connectionId: number;
  readonly application: string;
  /** The admin in whose name the application works. */
  readonly userId: number;
  /** Chosen by the application; the same key is the same change, however often it comes. */
  readonly requestKey: string;
  /** Of what was asked with the key. */
  readonly requestDigest: string;
  readonly kind: ChangeKind;
  readonly productId: number;
  readonly before: Facts;
  readonly after: Facts;
  /** Of what the product said afterwards; `null` when its content is not concerned. */
  readonly contentVersion: string | null;
  readonly undoesId: number | null;
  readonly createdAt: Date;
}

export interface IProductChange extends INewProductChange {
  readonly id: number;
}
