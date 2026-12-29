import { expect, it } from 'vitest';
import {
  hidePersonal,
  type IAnswerSchema,
  personalPaths,
} from '#modules/operations/api-bridge/policies/personal-fields.policy.js';

const personal: IAnswerSchema = { 'x-personal': true };
const components: Record<string, IAnswerSchema> = {
  Person: { properties: { id: {}, name: personal, friends: { items: { $ref: '#/components/schemas/Person' } } } },
};

it('finds what is personal through lists, references, kinds and unknown keys', () => {
  const schema: IAnswerSchema = {
    properties: {
      total: {},
      items: { items: { anyOf: [{ $ref: '#/components/schemas/Person' }, { properties: { phone: personal } }] } },
      byId: { additionalProperties: { properties: { email: personal } } },
    },
  };
  expect([...personalPaths(schema, components)].toSorted()).toEqual(['byId.*.email', 'items.name', 'items.phone']);
});

it('hides it wherever it is, and says so', () => {
  const answer = {
    total: 2,
    items: [
      { id: 1, name: 'Lan' },
      { id: 2, name: null },
    ],
    byId: { 7: { id: 7, email: 'lan@example.com' } },
  };
  expect(hidePersonal(answer, new Set(['items.name', 'byId.*.email']))).toEqual({
    isHidden: true,
    answer: {
      total: 2,
      items: [
        { id: 1, name: '[ẩn]' },
        { id: 2, name: null },
      ],
      byId: { 7: { id: 7, email: '[ẩn]' } },
    },
  });
});

it('leaves an answer without anything personal as it is', () => {
  expect(hidePersonal([{ id: 1, name: 'MG Zeta' }], new Set())).toEqual({
    isHidden: false,
    answer: [{ id: 1, name: 'MG Zeta' }],
  });
});
