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

/** What a tool that changes nothing says of itself, with the right it needs; without one it finds out by itself. */
export const readTool = (scope?: (typeof CONNECTION_SCOPES)[number]) => ({
  annotations: { readOnlyHint: true, openWorldHint: false },
  ...(scope && { scopes: [scope] }),
});

/** `openWorldHint`: it reads a page of somebody else, such as a picture. The key makes a repeated call harmless. */
export const writeTool = (hints: { readonly destructiveHint: boolean; readonly openWorldHint: boolean }) => ({
  annotations: { readOnlyHint: false, idempotentHint: true, ...hints },
  scopes: ['products:write'] satisfies (typeof CONNECTION_SCOPES)[number][],
});

/** Where an admin approves what applications propose. */
export const PROPOSALS_PAGE = '/admin/ai/connections/proposals';
