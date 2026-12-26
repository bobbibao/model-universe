import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPartnerProps, Partner, PartnerStatus } from '../../../domain/partners/partner.entity.js';

/** What happened to a profile, by whom. Append-only. */
export interface INewPartnerEvent {
  readonly partnerId: number;
  readonly actorUserId: number;
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface IPartnerEvent extends INewPartnerEvent {
  readonly id: number;
  readonly createdAt: Date;
}

export interface IPartnerFilter {
  readonly status?: PartnerStatus | undefined;
  /** A part of the public shop name; identity and bank fields are not searchable. */
  readonly search?: string | undefined;
  readonly offset: number;
  readonly limit: number;
}

export interface IPartnerPage {
  readonly partners: readonly Partner[];
  readonly count: number;
}

export interface IPartnerRepository {
  nextId(transaction: ITransaction): Promise<number>;
  /** Applications of one customer wait for each other, also before the first row exists. */
  lockApplicant(userId: number, transaction: ITransaction): Promise<void>;
  add(partner: Partner, transaction: ITransaction): Promise<void>;
  find(where: Partial<Pick<IPartnerProps, 'id' | 'userId'>>, transaction?: ITransaction): Promise<Partner | null>;
  /** The profile, locked until the transaction ends. Everywhere it is locked before the seller's listings. */
  lock(where: Partial<Pick<IPartnerProps, 'id' | 'userId'>>, transaction: ITransaction): Promise<Partner | null>;
  save(partner: Partner, transaction: ITransaction): Promise<void>;
  addEvent(event: INewPartnerEvent, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listEvents(partnerId: number): Promise<IPartnerEvent[]>;
  /** The newest first. */
  list(filter: IPartnerFilter): Promise<IPartnerPage>;
  listByIds(ids: readonly number[]): Promise<Partner[]>;
  countByStatus(): Promise<Partial<Record<PartnerStatus, number>>>;
}

export const PARTNER_REPOSITORY = Symbol('PARTNER_REPOSITORY');
