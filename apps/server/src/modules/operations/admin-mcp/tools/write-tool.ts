import type { ConnectionScope } from '../../connections/index.js';

/** `openWorldHint`: it reads a page of somebody else, such as a picture. The key makes a repeated call harmless. */
export const writeTool = (hints: { readonly destructiveHint: boolean; readonly openWorldHint: boolean }) => ({
  annotations: { readOnlyHint: false, idempotentHint: true, ...hints },
  scopes: ['products:write'] satisfies ConnectionScope[],
});

/** Where an admin approves what applications propose. */
export const PROPOSALS_PAGE = '/admin/ai/connections/proposals';
