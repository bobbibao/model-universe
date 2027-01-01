import * as z from 'zod/mini';

// `zod/mini` in everything a browser loads: the whole of zod weighs more than the page it checks.

/** A text without the blanks around it, at least so long. */
export const textField = (min: number, problem: string) => z.string().check(z.trim(), z.minLength(min, problem));

export const emailField = (problem: string) => z.pipe(z.string().check(z.trim()), z.email(problem));
