import type { Client } from 'pg';
import type { Row } from './catalog.js';

/** Where the private bucket keeps the evidence of the old shop. */
export const EVIDENCE_FOLDER = 'evidence/';

/**
 * The evidence of the old shop as files of the new one. A file keeps its id: contracts, applications and events name
 * it. `policies.commerce_evidence` stays as it was, for the copy of the files and its checksums.
 */
export async function addPrivateFiles(target: Client): Promise<void> {
  await target.query(`
    insert into media.media_object
      (id, upload_id, key, purpose, record_id, original_name, mime_type, size_bytes, sha256, uploaded_by_user_id,
       created_at)
    select id, md5('commerce_evidence:' || id)::uuid, '${EVIDENCE_FOLDER}' || disk_key, purpose, entity_id, original_name,
      mime_type, size_bytes, sha256, owner_user_id, created_at
    from policies.commerce_evidence`);
  await target.query(`
    alter sequence media.media_object_id_seq restart;
    select setval('media.media_object_id_seq', last_value, is_called) from policies.commerce_evidence_id_seq`);
}

/** What a person sees of a file, on both sides. */
const files = (table: string, key: string, uploader: string, record: string) => `
  select 'Private files: ' || purpose as name, count(*) as rows, sum(size_bytes) as bytes,
    md5(string_agg(concat_ws('|', id, ${key}, ${record}, ${uploader}, original_name, mime_type, sha256, created_at), ','
      order by id)) as checksum
  from ${table} group by purpose`;

export async function comparePrivateFiles(source: Client, target: Client): Promise<{ before: Row[]; after: Row[] }> {
  const [before, after] = await Promise.all([
    source.query<Row>(
      files(
        `(select id, purpose, "diskKey", "entityId", "ownerUserId", "originalName" as original_name,
          "mimeType" as mime_type, "sizeBytes" as size_bytes, sha256, "createdAt" as created_at
          from public.commerce_evidence) evidence`,
        `'${EVIDENCE_FOLDER}' || "diskKey"`,
        '"ownerUserId"',
        '"entityId"',
      ),
    ),
    target.query<Row>(files('media.media_object', 'key', 'uploaded_by_user_id', 'record_id')),
  ]);
  return { before: before.rows, after: after.rows };
}
