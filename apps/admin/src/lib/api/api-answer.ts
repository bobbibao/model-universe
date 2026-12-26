import type { components } from '@mu/api-client';
import { ApiProblem } from './api-problem';

interface IAnswer<TData> {
  readonly data?: TData;
  readonly error?: components['schemas']['ApiError'];
  readonly response: Response;
}

/** The body the server answered with; a refusal is thrown. */
export const bodyOf = <TData>({ data, error, response }: IAnswer<TData>): NonNullable<TData> => {
  if (!response.ok || data === undefined || data === null) throw new ApiProblem(response, error);
  return data;
};

/** For a write that answers with nothing. */
export const assertDone = ({ error, response }: IAnswer<unknown>): void => {
  if (!response.ok) throw new ApiProblem(response, error);
};
