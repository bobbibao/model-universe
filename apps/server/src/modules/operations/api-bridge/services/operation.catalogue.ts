import { Injectable } from '@nestjs/common';
import MiniSearch from 'minisearch';
import { z } from 'zod';
import { NotFoundError } from '#common/domain/errors.js';
import type { Permission } from '#platform/auth/permissions.js';
import { ApiDocument } from '#platform/http/api-document.js';
import type { Audience, ConnectionArea } from '../../connections/index.js';
import { areaOf, ownAreaOf } from '../policies/area.policy.js';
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
  /** `null`: everybody may do it, without an account. */
  readonly area: ConnectionArea | null;
  readonly parameters: readonly IParameter[];
  /** The JSON schema of what it takes besides. */
  readonly body: Readonly<Record<string, unknown>> | null;
  /** The name of the files it takes; an application gives links to them. */
  readonly files: string | null;
  /** How many of them at a time. */
  readonly maxFiles: number;
  /** What a form with files takes besides. */
  readonly formFields: Readonly<Record<string, unknown>>;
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
/** The access decorators of a route that is open to everybody write an empty one. */
const isForEverybody = (security: readonly Readonly<Record<string, unknown>>[]): boolean =>
  security.some((way) => Object.keys(way).length === 0);
/** It also learns who is signed in, so its answer can hold something of theirs. */
const isAboutPerson = (security: readonly Readonly<Record<string, unknown>>[]): boolean =>
  security.some((way) => Object.keys(way).length > 0);

interface IRoute {
  readonly id: string;
  readonly path: string;
  readonly method: string;
  readonly permission: Permission | undefined;
  readonly isOpen: boolean;
  readonly isPersonal: boolean;
}

/** `undefined`: nothing for them. Admins get their own site and what everybody may read, customers everything else. */
const areaFor = (
  audience: Audience,
  { id, path, method, permission, isOpen, isPersonal }: IRoute,
): ConnectionArea | null | undefined => {
  if (audience === 'admin') {
    const area = permission ? areaOf(permission) : areaForAdmins(id);
    return area ?? (method === 'get' && isOpen ? null : undefined);
  }
  if (permission) return undefined;
  return isOpen && !isPersonal ? null : ownAreaOf(path);
};

/** Customers see at most what the site shows them. */
const personalFor = (audience: Audience, id: string, paths: ReadonlySet<string>): ReadonlySet<string> | 'whole' => {
  if (audience === 'shop') return new Set();
  return isOnlyPersonal(id) ? 'whole' : paths;
};

/** A file of a form is written so in the document. */
const isFile = (schema: unknown): boolean => JSON.stringify(schema).includes('"format":"binary"');
/** Each is read from its address first, so an application gives no more than this at a time. */
const MAX_FILES = 10;
const maxFilesOf = (schema: unknown): number => {
  const { type, maxItems = MAX_FILES } = (schema ?? {}) as { readonly type?: string; readonly maxItems?: number };
  return type === 'array' ? Math.min(maxItems, MAX_FILES) : 1;
};

/**
 * What people can do through an application, straight from the OpenAPI document: admins every route of the admin site and
 * what everybody may read, customers every route of the shop. A new route is here without another line.
 */
@Injectable()
export class OperationCatalogue {
  private readonly known = new Map<Audience, ReadonlyMap<string, IOperation>>();
  private readonly indexes = new Map<Audience, MiniSearch>();

  constructor(private readonly document: ApiDocument) {}

  all(audience: Audience): ReadonlyMap<string, IOperation> {
    const known =
      this.known.get(audience) ?? new Map(this.read(audience).map((operation) => [operation.id, operation]));
    this.known.set(audience, known);
    return known;
  }

  get(id: string, audience: Audience): IOperation {
    const operation = this.all(audience).get(id);
    if (!operation) throw new NotFoundError(`There is no operation "${id}". Look for one with find_operation.`);
    return operation;
  }

  /** The best matches first. */
  search(words: string, limit: number, audience: Audience): IOperation[] {
    const index = this.indexes.get(audience) ?? this.buildIndex(audience);
    this.indexes.set(audience, index);
    return index
      .search(words, {
        prefix: (term) => term.length > 3,
        fuzzy: (term) => (term.length > 5 ? 0.2 : false),
        boost: { summary: 2, words: 2 },
      })
      .map(({ id }) => this.get(id as string, audience))
      .slice(0, limit);
  }

  private buildIndex(audience: Audience): MiniSearch {
    const index = new MiniSearch({ fields: ['summary', 'words', 'path', 'area'], processTerm: termOf });
    for (const { id, summary, path, area } of this.all(audience).values())
      index.add({ id, summary, path, area, words: wordsOf(id) });
    return index;
  }

  private read(audience: Audience): IOperation[] {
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
        const opened = { isOpen: isForEverybody(security), isPersonal: isAboutPerson(security) };
        const area = areaFor(audience, { id, path, method, permission, ...opened });
        if (isLeftOut({ id, path }) || area === undefined) return [];
        const answers = Object.entries(responses).filter(([status]) => status.startsWith('2'));
        const schema = answers[0]?.[1].content['application/json']?.schema;
        const form = Object.entries(requestBody?.content['multipart/form-data']?.schema.properties ?? {});
        const [files, filesSchema] = form.find(([, field]) => isFile(field)) ?? [];
        return {
          ...{ id, method, path, summary, area },
          parameters: parameters.flatMap(({ name, in: place, required: isRequired, schema: ofParameter }) =>
            place === 'path' || place === 'query'
              ? [{ name, in: place, isRequired, schema: ofParameter } as const]
              : [],
          ),
          body: requestBody?.content['application/json']?.schema ?? null,
          files: files ?? null,
          maxFiles: maxFilesOf(filesSchema),
          formFields: Object.fromEntries(form.filter(([, field]) => !isFile(field))),
          personal: personalFor(audience, id, personalPaths(schema ?? {}, schemas)),
        };
      }),
    );
  }
}
