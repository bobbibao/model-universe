export interface ISupplierDetails {
  readonly name: string;
  readonly contactName: string | null;
  readonly contactPhone: string | null;
  readonly contactEmail: string | null;
  readonly website: string | null;
  readonly logo: string | null;
  /** The shop still buys from them. */
  readonly isActive: boolean;
}

export interface ISupplier extends ISupplierDetails {
  readonly id: number;
  readonly createdAt: Date;
}
