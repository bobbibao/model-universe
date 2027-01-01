import { createHash, randomBytes } from 'node:crypto';
import type { IIncident } from '#common/application/incident-log.interface.js';

/** What the log keeps of an incident. */
export interface IIncidentDetails {
  readonly source: IIncident['source'];
  readonly where: string;
  readonly message: string;
  readonly code: string | null;
  readonly status: number | null;
  readonly userId: number | null;
  readonly role: string | null;
  readonly detail: string | null;
}

const MAX_WHERE_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 600;
const MAX_DETAIL_LENGTH = 800;
/** Letters and digits nobody mistakes for another. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REFERENCE_LENGTH = 6;

export const newReference = (): string =>
  Array.from(randomBytes(REFERENCE_LENGTH), (byte) => ALPHABET.charAt(byte % ALPHABET.length)).join('');

const clip = (text: string, length: number): string => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
/** The log is never deleted, so email addresses, phone and account numbers do not enter it. */
const withoutPersonalData = (text: string): string =>
  text.replaceAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]').replaceAll(/\+?\d(?:[ .-]?\d){8,}/g, '[number]');

export const toDetails = ({
  source,
  where,
  message,
  code,
  status,
  userId,
  role,
  detail,
}: IIncident): IIncidentDetails => ({
  source,
  where: clip(where, MAX_WHERE_LENGTH),
  message: clip(withoutPersonalData(message), MAX_MESSAGE_LENGTH),
  code: code ?? null,
  status: status ?? null,
  userId: userId ?? null,
  role: role ?? null,
  detail: detail ? clip(withoutPersonalData(detail), MAX_DETAIL_LENGTH) : null,
});

/** The same for every failure of one kind: ids and amounts differ between them and are left out. */
export const fingerprintOf = ({ source, where, code, message }: IIncidentDetails): string => {
  const withoutNumbers = (text: string) => text.replaceAll(/\d+/g, '#');
  return createHash('sha256')
    .update([source, withoutNumbers(where), code ?? '', withoutNumbers(message)].join('|'))
    .digest('hex')
    .slice(0, 16);
};
