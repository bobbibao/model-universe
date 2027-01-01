import type { CallToolResult } from '@modelcontextprotocol/server';
import { type ArgumentsHost, Catch } from '@nestjs/common';
import type { McpContext } from '@nestjs/mcp';
import { DomainError } from '#common/domain/domain.error.js';
import { ForbiddenError, NotFoundError } from '#common/domain/errors.js';
import { McpExceptionFilter } from '../../../growth/mcp/index.js';

/** By the reason of a refusal, where applications know it by another name. */
const CODES: Readonly<Record<string, string>> = {
  FILE_TYPE: 'UNSUPPORTED_IMAGE_FORMAT',
  PICTURE_UNREADABLE: 'FILE_DOWNLOAD_FAILED',
  PRODUCT_CHANGED: 'CONTENT_VERSION_CONFLICT',
  STORAGE_UNAVAILABLE: 'MEDIA_UPLOAD_FAILED',
};

/** When the shop itself failed. Every change is one transaction, so nothing of it is left. */
const FAILURES: Readonly<Record<string, string>> = {
  upload_product_images: 'MEDIA_UPLOAD_FAILED',
  change_product_pictures: 'PRODUCT_IMAGE_UPDATE_FAILED',
};

const AGAIN = 'Nothing was changed. Try once more with the same input; if it fails again, the person can try later.';
const NEXT_STEPS: Readonly<Record<string, string>> = {
  CONTENT_VERSION_CONFLICT:
    'Somebody changed the product meanwhile. Read it with get_shop_product, tell the person when their wish no longer ' +
    'fits, and send the change with the new contentVersion and a new idempotencyKey.',
  FILE_DOWNLOAD_FAILED:
    'Links to attached files are soon over. Call the tool again with the attached files, which gives new links. If it ' +
    'fails again, ask the person to attach the picture once more.',
  FILE_TOO_LARGE: 'Ask the person for a version of the picture under 5 MB.',
  INVALID_FILE_REFERENCE:
    'Send a picture the person attached with upload_product_images, as the attachment itself, and use the url it ' +
    'answers. When that is not possible, ask the person to attach the picture again.',
  INVALID_IMAGE_CONTENT: 'Ask the person to open the picture, save it again and attach the new file.',
  MEDIA_UPLOAD_FAILED: AGAIN,
  PERMISSION_DENIED:
    'The person can allow changes of products on the page of this connection on the admin site, or connect again.',
  PRODUCT_IMAGE_UPDATE_FAILED: AGAIN,
  PRODUCT_NOT_FOUND: 'Find the product with list_shop_products and use its id.',
  UNSUPPORTED_IMAGE_FORMAT: 'Ask the person for a JPG, PNG or WebP picture. A HEIC photo has to be saved as JPG first.',
};

const codeOf = (exception: unknown, tool: string): string => {
  if (!(exception instanceof DomainError)) return FAILURES[tool] ?? 'INTERNAL_ERROR';
  if (exception instanceof NotFoundError) return 'PRODUCT_NOT_FOUND';
  if (exception instanceof ForbiddenError) return 'PERMISSION_DENIED';
  const { reason, code } = exception;
  return CODES[reason ?? ''] ?? reason ?? code.toUpperCase();
};

/** Answers a refused or failed change with a code to act on, and what to do next. The rest is as for every tool. */
@Catch()
export class ToolProblemFilter extends McpExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost): CallToolResult {
    const answer = super.catch(exception, host);
    const [said] = answer.content;
    const code = codeOf(exception, host.getArgByIndex<McpContext>(1).name);
    const isExpected = exception instanceof DomainError;
    const problem = {
      code,
      error: isExpected ? exception.message : said?.type === 'text' ? said.text : undefined,
      whatNow: NEXT_STEPS[code],
      retryable: isExpected ? exception.isRetryable : true,
    };
    return { ...answer, content: [{ type: 'text', text: JSON.stringify(problem) }] };
  }
}
