export const AD_PLATFORMS = ['meta', 'google', 'tiktok'] as const;
export type AdPlatformName = (typeof AD_PLATFORMS)[number];

/** What the agent may do for growth; the owner gives each a mode of its own. */
export const GROWTH_CAPABILITIES = ['promotion', 'facebook_post', 'ads_meta', 'ads_google', 'ads_tiktok'] as const;
export type GrowthCapability = (typeof GROWTH_CAPABILITIES)[number];

/** Everything the agent may do; an outcome can be measured for each. */
export const AGENT_CAPABILITIES = [...GROWTH_CAPABILITIES, 'inventory', 'ops_tasks'] as const;
export type AgentCapability = (typeof AGENT_CAPABILITIES)[number];

/** `shadow` only proposes, `ask` waits for a person, `auto_low` acts alone inside the low-risk caps. */
export type AutonomyMode = 'off' | 'shadow' | 'ask' | 'auto_low';

export const adCapability = (platform: AdPlatformName) => `ads_${platform}` as const;

export type CampaignKind = 'promotion' | 'content' | 'ads' | 'mixed';

export const campaignKind = (channels: readonly GrowthCapability[]): CampaignKind => {
  const [first = 'mixed', ...others] = new Set(
    channels.map((channel) =>
      channel === 'promotion' ? ('promotion' as const) : channel === 'facebook_post' ? 'content' : 'ads',
    ),
  );
  return others.length ? 'mixed' : first;
};
