/** What the agent may do; the owner gives each a mode of its own. */
export type AgentCapability =
  'promotion' | 'facebook_post' | 'ads_meta' | 'ads_google' | 'ads_tiktok' | 'inventory' | 'ops_tasks';

/** `shadow` only proposes, `ask` waits for a person, `auto_low` acts alone inside the low-risk caps. */
export type AutonomyMode = 'off' | 'shadow' | 'ask' | 'auto_low';
