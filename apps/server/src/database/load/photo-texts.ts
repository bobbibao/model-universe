import type { Client } from 'pg';
import type { Row } from './catalog.js';

/** What an admin wrote on the photos of a product: a column of the product in the old shop, a table of marketing now. */
export async function copyPhotoTexts(source: Client, target: Client): Promise<void> {
  const { rows } = await source.query<{ readonly id: string; readonly content: string }>(
    `select id, "socialOverlay" as content from public.product where "socialOverlay" is not null`,
  );
  await target.query(
    `insert into marketing.product_photo_text (product_id, content, created_at, updated_at)
     select id, content, now(), now() from unnest($1::integer[], $2::jsonb[]) as text (id, content)`,
    [rows.map(({ id }) => id), rows.map(({ content }) => content)],
  );
}

const texts = (table: string, id: string, content: string) => `
  select 'Text on photos' as name, count(${content}) as count,
    md5(string_agg(${id} || ${content}::text, ',' order by ${id})) as checksum from ${table}`;

export async function comparePhotoTexts(source: Client, target: Client): Promise<{ before: Row[]; after: Row[] }> {
  const [before, after] = await Promise.all([
    source.query<Row>(texts('public.product', 'id', '"socialOverlay"')),
    target.query<Row>(texts('marketing.product_photo_text', 'product_id', 'content')),
  ]);
  return { before: before.rows, after: after.rows };
}
