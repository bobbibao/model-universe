import type { Tool } from '@modelcontextprotocol/server';

type ListedTool = Pick<Tool, 'annotations' | 'name' | 'title'>;
type Hint = 'destructiveHint' | 'openWorldHint' | 'readOnlyHint';

/** The tools that say this of themselves, by name. */
export const toolsSaying = (tools: readonly ListedTool[], hint: Hint, value: boolean): string[] =>
  tools
    .filter(({ annotations }) => annotations?.[hint] === value)
    .map(({ name }) => name)
    .toSorted();

/** Those Claude or ChatGPT could not sort on their page of permissions: no title, or a hint left to a guess. */
export const toolsSayingTooLittle = (tools: readonly ListedTool[]): string[] =>
  tools
    .filter(({ title, annotations: { readOnlyHint, destructiveHint, openWorldHint } = {} }) => {
      const isSaid = [readOnlyHint, destructiveHint, openWorldHint].every((hint) => hint !== undefined);
      return !title || !isSaid || (readOnlyHint === true && destructiveHint === true);
    })
    .map(({ name }) => name);
