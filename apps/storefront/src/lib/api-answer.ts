import type { paths } from '@mu/api-client';

/** The body the API answers a GET request with. */
export type AnswerOf<TPath extends keyof paths> = paths[TPath] extends {
  get: { responses: { 200: { content: { 'application/json': infer TBody } } } };
}
  ? TBody
  : never;
