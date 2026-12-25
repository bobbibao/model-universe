import type { CSSProperties } from 'react';

/** The type of React knows no custom properties. */
export const cssVariables = (variables: Readonly<Record<`--${string}`, string | number>>): CSSProperties => variables;
