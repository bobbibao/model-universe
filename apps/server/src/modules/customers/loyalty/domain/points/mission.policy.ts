/** Each gives its points once per member. */
export const MISSION_POINTS = { complete_profile: 20, first_order: 30, review: 10 } as const;
export type Mission = keyof typeof MISSION_POINTS;

export const MISSIONS: readonly { readonly key: Mission; readonly points: number }[] = (
  ['complete_profile', 'first_order', 'review'] as const
).map((key) => ({ key, points: MISSION_POINTS[key] }));

export const missionReference = (mission: Mission, userId: number): string => `mission:${mission}:${userId}`;

export const isMission = (key: string): key is Mission => Object.hasOwn(MISSION_POINTS, key);
