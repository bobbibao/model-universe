// Descriptions are plain text written by staff. They are read into blocks so the page can set them like an editorial
// page instead of a wall of text: the first line as a lead, "Label: value" lines as a fact sheet, "- item" lines as a
// list, and the shop's own boilerplate (delivery, contact) as a small note at the end.
export type DescriptionBlock =
  | { kind: 'lead' | 'text' | 'note'; text: string }
  | { kind: 'facts'; facts: { label: string; value: string }[] }
  | { kind: 'list'; items: string[] };
const BULLET = /^[-•*–]\s+/;
const FACT = /^([^:：]{2,28})[:：]\s+(.+)$/;
const SHOP_NOTE = /^(model universe|shop|cửa hàng)\b/i;
export const descriptionBlocks = (text: string): DescriptionBlock[] => {
  const blocks: DescriptionBlock[] = [];
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const last = blocks[blocks.length - 1];
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, '');
      if (last?.kind === 'list') last.items.push(item);
      else blocks.push({ kind: 'list', items: [item] });
      continue;
    }
    const fact = FACT.exec(line);
    if (fact && !/https?:/i.test(fact[1])) {
      const entry = { label: fact[1].trim(), value: fact[2].trim() };
      if (last?.kind === 'facts') last.facts.push(entry);
      else blocks.push({ kind: 'facts', facts: [entry] });
      continue;
    }
    if (SHOP_NOTE.test(line) && blocks.length > 0) blocks.push({ kind: 'note', text: line });
    else blocks.push({ kind: blocks.length === 0 ? 'lead' : 'text', text: line });
  }
  return blocks;
};
