import { z } from 'zod';
import { SWITCH_NAMES } from '../../application/ports/connection-switch.repository.interface.js';
import { CONNECTION_SCOPES } from '../../domain/connection-scope.js';

const scopes = z.array(z.enum(CONNECTION_SCOPES));

/** An id the sign-in made up. */
export const requestIdSchema = z.string().regex(/^[\w-]{20,64}$/);

const connectionSchema = z.object({
  id: z.int(),
  application: z.string(),
  returnHost: z.string(),
  /** What was allowed when the application was connected. */
  scopes,
  /** Of these, what it may not do until somebody allows it again. */
  blockedScopes: scopes,
  allowedBy: z.string(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
});
const switchName = z.enum(SWITCH_NAMES);

export const connectionsResponseSchema = z.object({
  /** Whether the server has the key it needs before anybody can turn it on. */
  isConfigured: z.boolean(),
  /** `admin`: applications of admins; `shop`: of customers; `shop-bridge`: all a customer can do, beyond the usual. */
  switches: z.array(z.object({ name: switchName, isOn: z.boolean(), version: z.int() })),
  /** What an admin enters in the application. */
  address: z.string(),
  customerCount: z.int(),
  connections: z.array(connectionSchema),
});

export const ownConnectionsResponseSchema = z.object({
  isOn: z.boolean(),
  /** What a customer enters in the application. */
  address: z.string(),
  connections: z.array(connectionSchema.omit({ allowedBy: true, blockedScopes: true })),
});

export const switchConnectionsSchema = z.object({
  name: switchName,
  isOn: z.boolean(),
  expectedVersion: z.int().min(0),
});
export type SwitchConnectionsDto = z.output<typeof switchConnectionsSchema>;

export const changeScopesSchema = z.object({
  /** What it may do from now on, of what was allowed when it was connected. */
  scopes,
  /** What it may do now, as the person saw it. */
  expectedScopes: scopes,
});
export type ChangeScopesDto = z.output<typeof changeScopesSchema>;

export const connectionRequestResponseSchema = z.object({
  application: z.string(),
  returnHost: z.string(),
  isOnOwnComputer: z.boolean(),
  scopes,
});

/** With the account it would be for: this browser may be signed in with another one than the person thinks. */
export const ownConnectionRequestResponseSchema = connectionRequestResponseSchema.extend({ account: z.string() });

export const allowConnectionSchema = z.object({ scopes: scopes.min(1) });
export type AllowConnectionDto = z.output<typeof allowConnectionSchema>;

export const answeredRequestResponseSchema = z.object({
  /** Where the browser goes on, on the same host. */
  continueTo: z.string(),
});
