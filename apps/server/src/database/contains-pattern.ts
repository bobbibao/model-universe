/** For `ILIKE`: finds `text` anywhere. A % or _ somebody types is that character, not a wildcard. */
export const containsPattern = (text: string): string => `%${text.replaceAll(/[\\%_]/g, String.raw`\$&`)}%`;
