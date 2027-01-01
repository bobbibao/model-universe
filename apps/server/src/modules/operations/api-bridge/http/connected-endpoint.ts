import { type DynamicModule, type Type, UseGuards, VERSION_NEUTRAL } from '@nestjs/common';
import { McpModule, type McpModuleOptions } from '@nestjs/mcp';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { type Audience, ConnectionsFacade, ConnectionsModule, SCOPES_OF } from '../../connections/index.js';
import { RETIRED_ADMIN_TOOLS } from '../policies/area.policy.js';
import { AddressLimitGuard } from './address-limit.guard.js';
import { authInfoOf } from './connected-application.js';

interface IEndpoint extends Pick<McpModuleOptions, 'name' | 'title' | 'instructions'> {
  readonly audience: Audience;
  /** Below `/api`, as `connections` knows it. */
  readonly path: string;
  /** Whose tools are here, and nobody else's. */
  readonly include: () => Type;
  /** Which of them are there now. */
  readonly isOffered?: (tool: string, connections: ConnectionsFacade) => Promise<boolean>;
}

/** The tool a request wants to run, if any. */
const calledTool = (request: unknown): unknown =>
  (request as { readonly body?: { readonly params?: { readonly name?: unknown } } } | undefined)?.body?.params?.name;

/** An endpoint for applications somebody connected, over the Model Context Protocol. `connections` says who comes in. */
export const connectedEndpoint = ({
  audience,
  path,
  include,
  isOffered = () => Promise.resolve(true),
  ...described
}: IEndpoint): DynamicModule =>
  McpModule.forRootAsync({
    imports: [ConnectionsModule],
    inject: [ConnectionsFacade],
    useFactory: (connections: ConnectionsFacade) => ({
      ...described,
      version: '1.0.0',
      include: [include()],
      filter: async ({ tools }, { request }) => {
        // An application that still knows one hears from it what became of it, and no other finds it.
        const isGone = (name: string) =>
          audience === 'admin' && RETIRED_ADMIN_TOOLS.has(name) && name !== calledTool(request);
        const answers = await Promise.all(
          tools.map(({ name }) => (isGone(name) ? Promise.resolve(false) : isOffered(name, connections))),
        );
        return { tools: tools.filter((_, index) => answers[index]) };
      },
      auth: {
        verifier: {
          verifyAccessToken: async (token) => {
            const application = await connections.verify(token, audience);
            return application && authInfoOf(token, connections.resources[audience], application);
          },
        },
        resource: connections.resources[audience],
        resourceName: 'Model Universe',
        authorizationServers: [connections.issuers[audience]],
        scopesSupported: [...SCOPES_OF[audience]],
        // Each tool names its scope. One for the endpoint would be the only one applications ask for.
      },
    }),
    path,
    // Applications keep the address people gave them.
    endpointVersion: VERSION_NEUTRAL,
    // The protocol describes its tools itself; the OpenAPI document leaves this route out.
    decorators: [Public(), UseGuards(AddressLimitGuard), ApiExcludeController()],
  });
