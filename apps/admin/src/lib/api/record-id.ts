import { ApiProblem } from './api-problem';

/** The id in the address of a page. An address that names no record is a page that does not exist. */
export const recordId = (text: string | undefined): number => {
  if (text === undefined || !/^[1-9]\d{0,8}$/.test(text))
    throw new ApiProblem(new Response(null, { status: 404 }), { error: 'No such record.', code: 'not_found' });
  return Number(text);
};
