import { z } from 'zod';
import { CONNECTION_SCOPES } from '../../domain/connection-scope.js';

const scopes = z.array(z.enum(CONNECTION_SCOPES));

/** An id the sign-in made up. */
export const requestIdSchema = z.string().regex(/^[\w-]{20,64}$/);

export const connectionsResponseSchema = z.object({
  isOn: z.boolean(),
  version: z.int(),
  /** Whether the server has the key it needs before anybody can turn it on. */
  isConfigured: z.boolean(),
  /** What a person enters in the application. */
  address: z.string(),
  connections: z.array(
    z.object({
      id: z.int(),
      application: z.string(),
      returnHost: z.string(),
      scopes,
      allowedBy: z.string(),
      createdAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
      lastUsedAt: z.iso.datetime().nullable(),
    }),
  ),
});

export const switchConnectionsSchema = z.object({ isOn: z.boolean(), expectedVersion: z.int().min(0) });
export type SwitchConnectionsDto = z.output<typeof switchConnectionsSchema>;

export const connectionRequestResponseSchema = z.object({
  application: z.string(),
  returnHost: z.string(),
  isOnOwnComputer: z.boolean(),
  scopes,
});

export const allowConnectionSchema = z.object({ scopes: scopes.min(1) });
export type AllowConnectionDto = z.output<typeof allowConnectionSchema>;

export const answeredRequestResponseSchema = z.object({
  /** Where the browser goes on, on the same host. */
  continueTo: z.string(),
});
