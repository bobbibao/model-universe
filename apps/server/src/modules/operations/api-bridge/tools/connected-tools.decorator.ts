import { applyDecorators, Injectable, UseFilters, UseGuards } from '@nestjs/common';
import { Public } from '#platform/auth/access.decorator.js';
import { McpExceptionFilter } from '../../../growth/mcp/index.js';
import type { ConnectionScope } from '../../connections/index.js';
import { ConnectionLimitGuard } from '../http/connection-limit.guard.js';

/**
 * A class of tools for connected applications. The token is checked before any of them runs, so `@Public()` only says that there
 * is no session of a browser.
 */
export const ConnectedTools = () =>
  applyDecorators(Injectable(), Public(), UseGuards(ConnectionLimitGuard), UseFilters(McpExceptionFilter));

/** What a tool that changes nothing says of itself, with the right it needs; without one it finds out by itself. */
export const readTool = (scope?: ConnectionScope) => ({
  annotations: { readOnlyHint: true, openWorldHint: false },
  ...(scope && { scopes: [scope] }),
});
