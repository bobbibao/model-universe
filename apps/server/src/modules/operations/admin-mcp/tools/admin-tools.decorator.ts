import { applyDecorators, Injectable, UseFilters, UseGuards } from '@nestjs/common';
import { Public } from '#platform/auth/access.decorator.js';
import { McpExceptionFilter } from '../../../growth/mcp/index.js';
import type { CONNECTION_SCOPES } from '../../connections/index.js';
import { ConnectionLimitGuard } from '../http/connection-limit.guard.js';

/**
 * A class of tools of this endpoint. The token is checked before any of them runs, so `@Public()` only says that there
 * is no session of a browser.
 */
export const AdminTools = () =>
  applyDecorators(Injectable(), Public(), UseGuards(ConnectionLimitGuard), UseFilters(McpExceptionFilter));

/** What every tool that changes nothing says of itself. */
export const READ_TOOL = {
  annotations: { readOnlyHint: true, openWorldHint: false },
  scopes: ['products:read'] satisfies (typeof CONNECTION_SCOPES)[number][],
};
