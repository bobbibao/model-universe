/** Where the shop pays the seller. */
export interface IPayoutAccount {
  readonly bankName: string;
  readonly bankAccount: string;
  readonly accountHolder: string;
}

/** What a seller declares about themselves; only the owner of the profile and admins see it. */
export interface IPartnerApplication extends IPayoutAccount {
  readonly legalName: string;
  /** The public name of their shop. */
  readonly displayName: string;
  readonly phone: string;
  readonly pickupAddress: string;
  readonly experience: string;
}

export const payoutAccountOf = ({ bankName, bankAccount, accountHolder }: IPayoutAccount): IPayoutAccount => ({
  bankName,
  bankAccount,
  accountHolder,
});

export const isSamePayoutAccount = (one: IPayoutAccount, other: IPayoutAccount): boolean =>
  one.bankName === other.bankName && one.bankAccount === other.bankAccount && one.accountHolder === other.accountHolder;
