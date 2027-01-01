import type { McpContext } from '@nestjs/mcp';
import { connectedApplication } from '../../api-bridge/index.js';
import type { ConnectionScope } from '../../connections/index.js';
import type { IRecordedChange, IRequester } from '../application/services/change.recorder.js';
import type { ChangeAnswer } from './change.schema.js';

/** `openWorldHint`: it reads a page of somebody else, such as a picture. The key makes a repeated call harmless. */
export const writeTool = (hints: { readonly destructiveHint: boolean; readonly openWorldHint: boolean }) => ({
  annotations: { readOnlyHint: false, idempotentHint: true, ...hints },
  scopes: ['products:write'] satisfies ConnectionScope[],
});

/** Where an admin approves what applications propose. */
export const PROPOSALS_PAGE = '/admin/ai/connections/proposals';

export const workerOf = ({ authInfo }: McpContext): IRequester['by'] => {
  const { application, connectionId, userId } = connectedApplication(authInfo);
  return { application, connectionId, userId };
};

export const requesterOf = (key: string, context: McpContext): IRequester => ({ key, by: workerOf(context) });

export const changeAnswerOf = (
  { id, productId, contentVersion, isRepeated, before, after }: IRecordedChange,
  whatNow: string,
  adminUrl: string,
): ChangeAnswer => ({
  ...{ changeId: id, productId, contentVersion, isRepeated, whatNow, before, after },
  adminUrl: `${adminUrl}/admin/products/${productId}`,
});
