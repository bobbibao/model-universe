import { createHash } from 'node:crypto';

/** Who asks for an entry in a ledger, and the key of their request: the same request again finds the entry it made. */
export interface IKeyedRequest {
  readonly actorUserId: number;
  readonly requestKey: string;
}

const digestOf = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** A key belongs to the person who sent it and can be longer than the column. */
export const requestIdentity = ({ actorUserId, requestKey }: IKeyedRequest, content: object) => ({
  requestKey: digestOf([actorUserId, requestKey]),
  requestDigest: digestOf(content),
});
