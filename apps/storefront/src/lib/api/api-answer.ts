import type { paths } from '@mu/api-client';

interface IJson<TBody> {
  readonly content: { readonly 'application/json': TBody };
}

/** The body the API answers a GET request with. */
export type AnswerOf<TPath extends keyof paths> = paths[TPath] extends {
  get: { responses: { 200: IJson<infer TBody> } };
}
  ? TBody
  : never;

/** The body the API answers a POST request with. */
export type PostAnswerOf<TPath extends keyof paths> = paths[TPath] extends {
  post: { responses: { 200: IJson<infer TBody> } | { 201: IJson<infer TBody> } };
}
  ? TBody
  : never;
