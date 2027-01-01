import type { AnswerOf } from '@/lib/api/api-answer';

export type OwnConnections = AnswerOf<'/api/v1/connections'>;
export type Connection = OwnConnections['connections'][number];
export type ConnectionRequest = AnswerOf<'/api/v1/connections/requests/{requestId}'>;
export type Scope = ConnectionRequest['scopes'][number];

const AREAS = ['orders', 'points', 'trade', 'account'] as const;

/** The areas an application asks for or has, with what it may do there. */
export const areasOf = (scopes: readonly Scope[]) =>
  AREAS.flatMap((area) => {
    const read = scopes.find((scope) => scope === `my-${area}:read`);
    const write = scopes.find((scope) => scope === `my-${area}:write`);
    return read || write ? [{ area, read, write }] : [];
  });

/** Changing something needs to see it, so a tick takes the other one along. */
export const withScope = (
  asked: readonly Scope[],
  allowed: readonly Scope[],
  scope: Scope,
  isWanted: boolean,
): readonly Scope[] => {
  const along = `${scope.slice(0, scope.indexOf(':'))}:${isWanted ? 'read' : 'write'}`;
  return asked.filter((known) => (known === scope || known === along ? isWanted : allowed.includes(known)));
};
