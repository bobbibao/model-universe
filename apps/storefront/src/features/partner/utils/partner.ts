import type { paths } from '@mu/api-client';
import type { AnswerOf } from '@/lib/api/api-answer';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

export type Partner = NonNullable<AnswerOf<'/api/v1/partners/application'>['partner']>;
export type PartnerApplication = Partner['application'];
export type PartnerStep =
  paths['/api/v1/partners/application/{partnerId}/actions']['post']['requestBody']['content']['application/json'];

export const PROFILE_FIELDS = [
  ...(['legalName', 'displayName', 'phone', 'pickupAddress'] as const),
  ...(['experience', 'bankName', 'bankAccount', 'accountHolder'] as const),
] as const;

/** Photos of an identity document or of a bank account. */
export const MAX_FILES = 3;

export const askPartner = async (): Promise<Partner | null> =>
  (await answerOf(visitorApi().GET('/api/v1/partners/application'))).partner;

const REVISABLE: ReadonlySet<Partner['status']> = new Set(['submitted', 'changes_requested', 'rejected']);
export const canRevise = ({ status }: Partner): boolean => REVISABLE.has(status);

const SELLING: ReadonlySet<Partner['status']> = new Set(['verified', 'restricted']);
export const canSell = ({ status }: Partner): boolean => SELLING.has(status);

/** Sellers the shop has verified once can move their payouts to another account, or stop. */
export const hasSellerAccount = (partner: Partner): boolean => canSell(partner) || partner.status === 'suspended';

const NOTED: ReadonlySet<string> = new Set(['request_changes', 'reject']);

/** What the shop wrote with its last request or refusal. */
export const shopNoteOf = ({ status, events }: Partner): string | null => {
  if (status !== 'changes_requested' && status !== 'rejected') return null;
  const last = events.toSorted((a, b) => b.id - a.id).find(({ action }) => NOTED.has(action));
  const reason = last?.details.reason;
  return typeof reason === 'string' ? reason : null;
};

/** People write an account number with spaces, dots and dashes; the bank takes only its letters and digits. */
export const accountNumberOf = (typed: string): string => typed.replaceAll(/[\s.-]/g, '');

const SHOWN_DIGITS = 4;

/** "•••• 2111" of "0333 222 111". */
export const maskedAccount = (account: string): string => {
  const compact = account.replaceAll(/\s/g, '');
  return compact.length > SHOWN_DIGITS ? `•••• ${compact.slice(-SHOWN_DIGITS)}` : account;
};
