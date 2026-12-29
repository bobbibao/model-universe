import { Injectable } from '@nestjs/common';
import MiniSearch from 'minisearch';
import { z } from 'zod';
import { NotFoundError } from '#common/domain/errors.js';
import type { Permission } from '#platform/auth/permissions.js';
import { ApiDocument } from '#platform/http/api-document.js';
import type { ConnectionArea } from '../../connections/index.js';
import { areaOf } from '../policies/area.policy.js';
import { areaForAdmins, isLeftOut, isOnlyPersonal } from '../policies/exceptions.policy.js';
import { type IAnswerSchema, personalPaths } from '../policies/personal-fields.policy.js';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

interface IParameter {
  readonly name: string;
  readonly in: 'path' | 'query';
  readonly isRequired: boolean;
  readonly schema: Readonly<Record<string, unknown>>;
}

/** One route of the API. */
export interface IOperation {
  /** Such as `AdminOrder.list`. */
  readonly id: string;
  readonly method: (typeof METHODS)[number];
  readonly path: string;
  readonly summary: string;
  /** `null`: everybody may read it, without an account. */
  readonly area: ConnectionArea | null;
  readonly parameters: readonly IParameter[];
  /** The JSON schema of what it takes besides. */
  readonly body: Readonly<Record<string, unknown>> | null;
  /** The name of the files it takes; an application gives links to them. */
  readonly files: string | null;
  /** Where its answer holds something personal, see `personalPaths()`; `whole` when there is nothing else in it. */
  readonly personal: ReadonlySet<string> | 'whole';
}

const operationSchema = z.object({
  operationId: z.string(),
  summary: z.string().default(''),
  'x-permission': z.custom<Permission>((value) => typeof value === 'string').optional(),
  security: z.array(z.record(z.string(), z.unknown())).default([]),
  parameters: z
    .array(
      z.object({
        name: z.string(),
        in: z.string(),
        required: z.boolean().default(false),
        schema: z.record(z.string(), z.unknown()).default({}),
      }),
    )
    .default([]),
  requestBody: z
    .object({ content: z.record(z.string(), z.object({ schema: z.record(z.string(), z.unknown()) })) })
    .optional(),
  responses: z.record(
    z.string(),
    z.object({
      content: z.record(z.string(), z.object({ schema: z.custom<IAnswerSchema>().optional() })).default({}),
    }),
  ),
});

/** `AdminOrderController_list_v1` */
const idOf = (operationId: string): string => operationId.replace('Controller_', '.').replace(/_v\d+$/, '');
/** `AdminOrder.listByModel` */
const wordsOf = (id: string): string => id.replaceAll(/([a-z])([A-Z])/g, '$1 $2').replace('.', ' ');
/** They are in every summary, and say nothing of what somebody looks for. */
const SMALL_WORDS: ReadonlySet<string> = new Set(
  'a an and are at by for from in is it its of on one or that the their to was what when which who with'.split(' '),
);
/** "Refunds" finds "refund", and "policies" finds "policy". */
const termOf = (word: string): string | null => {
  const term = word.toLowerCase();
  return SMALL_WORDS.has(term) ? null : term.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
};
/** The access decorator of a route that is open to everybody writes exactly this. */
const isPublic = (security: readonly Readonly<Record<string, unknown>>[]): boolean =>
  security.length === 1 && Object.keys(security[0] ?? {}).length === 0;

/**
 * What admins can do through an application: every route of the admin site and what everybody may read, straight from the
 * OpenAPI document. A new route is here without another line.
 */
@Injectable()
export class OperationCatalogue {
  private operations: ReadonlyMap<string, IOperation> | undefined;
  private index: MiniSearch | undefined;

  constructor(private readonly document: ApiDocument) {}

  all(): ReadonlyMap<string, IOperation> {
    return (this.operations ??= new Map(this.read().map((operation) => [operation.id, operation])));
  }

  get(id: string): IOperation {
    const operation = this.all().get(id);
    if (!operation) throw new NotFoundError(`There is no operation "${id}". Look for one with find_operation.`);
    return operation;
  }

  /** The best matches first. */
  search(words: string, limit: number): IOperation[] {
    this.index ??= this.buildIndex();
    return this.index
      .search(words, {
        prefix: (term) => term.length > 3,
        fuzzy: (term) => (term.length > 5 ? 0.2 : false),
        boost: { summary: 2, words: 2 },
      })
      .map(({ id }) => this.get(id as string))
      .slice(0, limit);
  }

  private buildIndex(): MiniSearch {
    const index = new MiniSearch({ fields: ['summary', 'words', 'path', 'area'], processTerm: termOf });
    for (const { id, summary, path, area } of this.all().values())
      index.add({ id, summary, path, area, words: wordsOf(id) });
    return index;
  }

  private read(): IOperation[] {
    const { paths, components } = this.document.read();
    const schemas = (components?.schemas ?? {}) as Readonly<Record<string, IAnswerSchema>>;
    return Object.entries(paths).flatMap(([path, item]) =>
      METHODS.flatMap((method) => {
        if (!item[method]) return [];
        const { operationId, summary, parameters, responses, security, requestBody, ...found } = operationSchema.parse(
          item[method],
        );
        const permission = found['x-permission'];
        const id = idOf(operationId);
        const area = permission ? areaOf(permission) : areaForAdmins(id);
        if (isLeftOut({ id, path }) || !(area || (method === 'get' && isPublic(security)))) return [];
        const answers = Object.entries(responses).filter(([status]) => status.startsWith('2'));
        const schema = answers[0]?.[1].content['application/json']?.schema;
        const files = requestBody?.content['multipart/form-data']?.schema.properties;
        return {
          ...{ id, method, path, summary, area: area ?? null },
          parameters: parameters.flatMap(({ name, in: place, required: isRequired, schema: ofParameter }) =>
            place === 'path' || place === 'query'
              ? [{ name, in: place, isRequired, schema: ofParameter } as const]
              : [],
          ),
          body: requestBody?.content['application/json']?.schema ?? null,
          files: files ? (Object.keys(files)[0] ?? null) : null,
          personal: isOnlyPersonal(id) ? 'whole' : personalPaths(schema ?? {}, schemas),
        };
      }),
    );
  }
}
