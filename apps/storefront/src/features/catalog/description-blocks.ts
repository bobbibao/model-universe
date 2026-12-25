interface IFact {
  readonly label: string;
  readonly value: string;
}

/** Staff write plain text; read into blocks it is set like a page instead of a wall of words. */
export type DescriptionBlock =
  | { readonly kind: 'lead' | 'note' | 'text'; readonly text: string }
  | { readonly kind: 'facts'; readonly facts: readonly IFact[] }
  | { readonly kind: 'list'; readonly items: readonly string[] };

const BULLET = /^[-•*–]\s+/;
const FACT = /^([^:：]{2,28})[:：]\s+(.+)$/;
const SHOP_NOTE = /^(model universe|shop|cửa hàng)\b/i;

const factOf = (line: string): IFact | undefined => {
  const [, label = '', value = ''] = FACT.exec(line) ?? [];
  return label === '' || /https?:/i.test(label) ? undefined : { label: label.trim(), value: value.trim() };
};

const blockOf = (line: string, isFirst: boolean): DescriptionBlock => {
  if (BULLET.test(line)) return { kind: 'list', items: [line.replace(BULLET, '')] };
  const fact = factOf(line);
  if (fact) return { kind: 'facts', facts: [fact] };
  if (isFirst) return { kind: 'lead', text: line };
  return { kind: SHOP_NOTE.test(line) ? 'note' : 'text', text: line };
};

/** The first line leads; `Name: value` and `- item` lines gather into one block with those before them. */
export const descriptionBlocks = (text: string): readonly DescriptionBlock[] => {
  const blocks: DescriptionBlock[] = [];
  for (const line of text.split(/\n+/).map((raw) => raw.trim())) {
    if (line === '') continue;
    const block = blockOf(line, blocks.length === 0);
    const last = blocks.at(-1);
    if (last?.kind === 'list' && block.kind === 'list')
      blocks.splice(-1, 1, { kind: 'list', items: [...last.items, ...block.items] });
    else if (last?.kind === 'facts' && block.kind === 'facts')
      blocks.splice(-1, 1, { kind: 'facts', facts: [...last.facts, ...block.facts] });
    else blocks.push(block);
  }
  return blocks;
};
