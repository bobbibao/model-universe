import { expect, it } from 'vitest';
import type { IChangeRule } from '#modules/operations/api-bridge/policies/change-rule.js';
import type { IOperation, OperationCatalogue } from '#modules/operations/api-bridge/services/operation.catalogue.js';
import type { OperationRunner } from '#modules/operations/api-bridge/services/operation.runner.js';
import { StateReader } from '#modules/operations/api-bridge/services/state.reader.js';
import type { IApplicationAtWork } from '#modules/operations/connections/index.js';

const ROOT = '/api/v1/admin';
const operation = (id: string, method: IOperation['method'], path: string, names: string[] = []): IOperation => ({
  ...{ id, method, path: `${ROOT}${path}`, summary: id, area: 'orders', body: null, files: null, maxFiles: 1 },
  formFields: {},
  parameters: names.map((name) => ({
    ...{ name, in: path.includes(`{${name}}`) ? 'path' : 'query', isRequired: false, schema: {} },
  })),
  personal: new Set(['items.phone']),
});
const LIST = operation('Things.list', 'get', '/things', ['page', 'perPage']);
const GET = operation('Parts.get', 'get', '/things/{thingId}/parts/{partId}', ['thingId', 'partId']);
const CHANGE = operation('Things.change', 'put', '/things/{thingId}', ['thingId']);
const CHANGE_PART = operation('Parts.change', 'post', '/things/{thingId}/parts/{partId}/colour', ['thingId', 'partId']);
const RULE: IChangeRule = { sentence: 'Đổi' };
const BY: IApplicationAtWork = {
  ...{ connectionId: 1, audience: 'admin', userId: 1, application: 'Claude' },
  scopes: ['orders:read'],
};

const readerOf = (answer: (id: string, input: Readonly<Record<string, unknown>>) => unknown) => {
  const all = new Map([LIST, GET, CHANGE, CHANGE_PART].map((known) => [known.id, known]));
  const catalogue = { all: () => all, get: (id: string) => all.get(id)! };
  const runner = {
    look: ({ id }: IOperation, input: Readonly<Record<string, unknown>>) => Promise.resolve(answer(id, input)),
  };
  return new StateReader(catalogue as unknown as OperationCatalogue, runner as unknown as OperationRunner);
};

it('looks for the record of a list on every page, and hides what is personal in it', async () => {
  const thing = { id: 250, name: 'A', phone: '0987654321' };
  const reader = readerOf((_, { page }) => ({ items: page === 3 ? [thing] : [{ id: 1 }], total: 250 }));
  expect((await reader.read(RULE, CHANGE, { thingId: 250 }, BY)).shown).toEqual([{ ...thing, phone: '[ẩn]' }]);
  expect((await reader.read(RULE, CHANGE, { thingId: 250 }, BY, { isForPerson: true })).shown).toEqual([thing]);
  await expect(reader.read(RULE, CHANGE, { thingId: 9 }, BY)).rejects.toThrow('Things.list does not have it');
});

it('shows nothing of an area the connection may not read, and compares it all the same', async () => {
  const at = (name: string) => readerOf(() => ({ items: [{ id: 5, name }], total: 1 }));
  const narrow = { ...BY, scopes: [] };
  const { shown, digest } = await at('A').read(RULE, CHANGE, { thingId: 5 }, narrow);
  expect(shown).toEqual([undefined]);
  expect((await at('B').read(RULE, CHANGE, { thingId: 5 }, narrow)).digest).not.toBe(digest);
});

it('reads the record itself when the path has a route for it, and forgets the time of reading', async () => {
  const asked: unknown[] = [];
  const reader = readerOf((id, input) => {
    asked.push([id, input]);
    return { colour: 'red', asOf: `read ${asked.length}` };
  });
  const first = await reader.read(RULE, CHANGE_PART, { thingId: 1, partId: 2, colour: 'blue' }, BY);
  expect(asked).toEqual([['Parts.get', { thingId: 1, partId: 2 }]]);
  expect((await reader.read(RULE, CHANGE_PART, { thingId: 1, partId: 2 }, BY)).digest).toBe(first.digest);
});
