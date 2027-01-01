import { isObject } from './is-object.ts';

/** What an answer says, without the wrapping the first shop puts around it. The new server sends it like this. */
export const businessAnswer = (body: unknown): unknown => {
  if (!isObject(body)) return body;
  if (isObject(body.payload)) {
    const { data, pagination, ...rest } = body.payload;
    const { page, per_page: perPage, total } = isObject(pagination) ? pagination : {};
    return { ...rest, items: data, page, perPage, total };
  }
  if ('rows' in body && 'count' in body) {
    const { rows, count, ...rest } = body;
    return { ...rest, items: rows, total: count };
  }
  const isWrapped = 'userMessages' in body || Object.keys(body).join() === 'data';
  return isWrapped ? body.data : body;
};
