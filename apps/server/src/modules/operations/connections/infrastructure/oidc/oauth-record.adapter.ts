import { type Adapter, type AdapterPayload, errors } from 'oidc-provider';
import type { OauthRecordRepository } from '../persistence/oauth-record.repository.js';

/** One kind of record of the library. */
export class OauthRecordAdapter implements Adapter {
  constructor(
    private readonly kind: string,
    private readonly records: OauthRecordRepository,
  ) {}

  async upsert(id: string, payload: AdapterPayload, expiresIn = 0): Promise<void> {
    if (this.kind !== 'ReplayDetection') return this.records.save(this.kind, id, payload, expiresIn);
    // The library looks first and saves then; of two requests with one proof at the same moment both would get through.
    if (!(await this.records.saveNew(this.kind, id, payload, expiresIn)))
      throw new errors.InvalidClientAuth('client assertion tokens must only be used once');
  }

  async find(id: string): Promise<AdapterPayload | undefined> {
    return (await this.records.find(this.kind, id)) as AdapterPayload | undefined;
  }

  async consume(id: string): Promise<void> {
    if (!(await this.records.consume(this.kind, id))) throw new errors.InvalidGrant('already used');
  }

  async destroy(id: string): Promise<void> {
    // The library ends the grant of a code or token that comes a second time, or that the application gives back.
    if (this.kind === 'Grant') await this.records.endGrant(id);
    else await this.records.remove(this.kind, id);
  }

  /** The end of the grant, which always follows, takes the records of every kind along. */
  revokeByGrantId(): Promise<void> {
    return Promise.resolve();
  }

  /** Only for the sign-in of devices, which is off. */
  findByUserCode(): Promise<undefined> {
    return Promise.resolve(undefined);
  }

  /** Only for tokens that end with a session in the browser; ours do not. */
  findByUid(): Promise<undefined> {
    return Promise.resolve(undefined);
  }
}
