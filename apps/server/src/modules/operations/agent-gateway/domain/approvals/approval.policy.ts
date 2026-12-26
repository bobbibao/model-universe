import type { AgentCapability } from '../settings/capability.js';
import { AgentRefusedError } from '../actions/agent-refused.error.js';
import type { IAgentSettings } from '../settings/agent-settings.js';

export type WriteClass = 'shop_change' | 'protective' | 'ingestion';
export type ApprovalMode = 'admin' | 'grant' | 'auto_low' | 'protective' | 'ingestion';

/**
 * Who allowed a write that is not protective: a person with a grant, or the owner's mode for the capability inside the
 * low-risk caps. The kill switch comes first and stops approved writes too.
 */
export const decideApproval = (
  { isAgentEnabled, modes }: IAgentSettings,
  {
    capability,
    isGranted,
    isLowRisk,
  }: { readonly capability: AgentCapability; readonly isGranted: boolean; readonly isLowRisk: boolean },
): 'grant' | 'auto_low' => {
  if (!isAgentEnabled)
    throw new AgentRefusedError('agent_disabled', 'the owner switched the agent off (growth.enabled)');
  if (isGranted) return 'grant';
  const mode = modes[capability];
  if (mode !== 'auto_low')
    throw new AgentRefusedError('approval_required', `no approval grant and a capability is in ${mode}`, mode);
  if (!isLowRisk)
    throw new AgentRefusedError('approval_required', 'no approval grant and above the low-risk caps', 'above_low_caps');
  return 'auto_low';
};
