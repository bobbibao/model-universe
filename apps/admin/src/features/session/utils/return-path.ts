const RETURN_PARAM = 'next';

export const signInPath = (returnPath: string): string =>
  returnPath === '/' ? '/login' : `/login?${new URLSearchParams({ [RETURN_PARAM]: returnPath }).toString()}`;

/** Where to go after signing in. Only a page of this site: the address may come from a link somebody sent. */
export const returnPathOf = (search: URLSearchParams): string => {
  const path = search.get(RETURN_PARAM);
  return path && /^\/(?![/\\])/.test(path) ? path : '/';
};
