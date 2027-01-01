import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { type Audience, type IApplicationAtWork, PERSONAL_SCOPE } from '../../connections/index.js';
import type { IChangeRule, ILook } from '../policies/change-rule.js';
import { hidePersonal } from '../policies/personal-fields.policy.js';
import type { OperationInput } from '../policies/operation-input.policy.js';
import { type IOperation, OperationCatalogue } from './operation.catalogue.js';
import { missingScopes, OperationRunner } from './operation.runner.js';

/** `/api/v1` */
const PARTS_OF_ROOT = 3;
const PER_PAGE = 100;
const MAX_PAGES = 50;
/** They differ each time, and nothing changed. */
const TIMES_OF_READING: ReadonlySet<string> = new Set(['asOf', 'serverTime']);

export interface ISeenState {
  /** What the connection may see of it, or everything for the person at the page of the shop. */
  readonly shown: readonly unknown[];
  readonly digest: string;
}

type Fields = Readonly<Record<string, unknown>>;

/** The one record of a list, wherever the answer has its lists. */
const recordIn = (answer: unknown, { isRecord, list }: ILook): unknown => {
  if (!isRecord) return answer;
  const { [list ?? '']: wanted, ...others } = (answer ?? {}) as Fields;
  const lists = Array.isArray(answer) ? [answer] : wanted ? [wanted] : Object.values(others).filter(Array.isArray);
  return lists.flat().find((item) => isRecord(item as Fields));
};

interface IFound {
  readonly state: unknown;
  /** The same without what this connection may not see. */
  readonly shown: unknown;
}

const shownTo = ({ scopes }: IApplicationAtWork, read: IOperation, answer: unknown): unknown => {
  if (missingScopes(read, scopes).length > 0) return null;
  const isPersonalHidden = read.personal !== 'whole' && !scopes.includes(PERSONAL_SCOPE);
  return isPersonalHidden ? hidePersonal(answer, read.personal).answer : answer;
};

/** What a change is about as it is now, read like the site reads it. */
@Injectable()
export class StateReader {
  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
  ) {}

  async read(
    { looks }: IChangeRule,
    operation: IOperation,
    input: OperationInput,
    application: IApplicationAtWork,
    { isForPerson = false }: { readonly isForPerson?: boolean } = {},
  ): Promise<ISeenState> {
    const looked = looks ? looks(input) : this.looksAlong(operation, input, application.audience);
    const records = await Promise.all(looked.map((look) => this.find(look, application)));
    const text = JSON.stringify(
      records.map(({ state }) => state),
      (key, value: unknown) => (TIMES_OF_READING.has(key) ? undefined : value),
    );
    return {
      shown: records.map(({ state, shown }) => (isForPerson ? state : shown)),
      digest: createHash('sha256').update(text).digest('hex'),
    };
  }

  /** Page by page, when it is one of a list. */
  private async find(look: ILook, application: IApplicationAtWork): Promise<IFound> {
    const read = this.catalogue.get(look.operation, application.audience);
    const hasPages = look.isRecord !== undefined && read.parameters.some(({ name }) => name === 'perPage');
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const input = { ...look.input, ...(hasPages && { page, perPage: PER_PAGE }) };
      const answer = await this.runner.look(read, input, application);
      const state = recordIn(answer, look);
      if (state !== undefined) return { state, shown: recordIn(shownTo(application, read, answer), look) };
      if (!hasPages || (answer as { readonly total: number }).total <= page * PER_PAGE) break;
    }
    throw new NotFoundError(`${read.id} does not have it.`);
  }

  /** The nearest read on the way of the path: the record itself, or the list it is in. */
  private looksAlong({ path }: IOperation, input: OperationInput, audience: Audience): ILook[] {
    const parts = path.split('/');
    for (let count = parts.length; count > PARTS_OF_ROOT; count -= 1) {
      const read = this.readAt(parts.slice(0, count).join('/'), audience);
      if (!read) continue;
      const names = read.parameters.filter((parameter) => parameter.in === 'path').map(({ name }) => name);
      const known = Object.fromEntries(names.map((name) => [name, input[name]]));
      if (parts[count - 1]?.startsWith('{')) return [{ operation: read.id, input: known }];
      const next = /^\{(\w+)\}$/.exec(parts[count] ?? '')?.[1];
      if (next === undefined) return [];
      const wanted = String(input[next]);
      const isRecord = ({ id, key, idempotencyKey }: Fields) =>
        String(next === 'key' ? (key ?? idempotencyKey) : id) === wanted;
      return [{ operation: read.id, input: known, isRecord }];
    }
    return [];
  }

  private readAt(path: string, audience: Audience): IOperation | undefined {
    return [...this.catalogue.all(audience).values()].find((known) => known.method === 'get' && known.path === path);
  }
}
