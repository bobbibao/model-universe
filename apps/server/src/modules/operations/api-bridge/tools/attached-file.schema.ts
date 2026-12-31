import { z } from 'zod';

/**
 * A file as ChatGPT hands it over: it fills in the link itself, for the inputs a tool names in `openai/fileParams`, and
 * refuses a tool whose file has other fields, a default or a choice of types. A phone sometimes sends a word instead.
 */
export const attachedFileSchema = z.object(
  {
    download_url: z.string().describe('A link to the content that works for a short time.'),
    file_id: z.string(),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  },
  {
    error:
      'INVALID_FILE_REFERENCE: this is no attached file. Pass the attachment itself, not its name, a path such as ' +
      '/mnt/data or a sandbox link. When that is not possible, ask the person to attach the picture again.',
  },
);
