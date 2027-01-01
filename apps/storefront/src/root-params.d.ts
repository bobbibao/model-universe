/** Next writes the same into `.next/types`, but only once it has run. */
declare module 'next/root-params' {
  export function locale(): Promise<string>;
}
