import { type DynamicModule, type Type, UseGuards, VERSION_NEUTRAL } from '@nestjs/common';
import { McpModule, type McpModuleOptions } from '@nestjs/mcp';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { type Audience, ConnectionsFacade, ConnectionsModule, SCOPES_OF } from '../../connections/index.js';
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

/** An endpoint for applications somebody connected, over the Model Context Protocol. `connections` says who comes in. */
export const connectedEndpoint = ({ audience, path, include, isOffered, ...described }: IEndpoint): DynamicModule =>
  McpModule.forRootAsync({
    imports: [ConnectionsModule],
    inject: [ConnectionsFacade],
    useFactory: (connections: ConnectionsFacade) => ({
      ...described,
      version: '1.0.0',
      include: [include()],
      ...(isOffered && {
        filter: async ({ tools }) => {
          const answers = await Promise.all(tools.map(({ name }) => isOffered(name, connections)));
          return { tools: tools.filter((_, index) => answers[index]) };
        },
      }),
      auth: {
        verifier: {
          verifyAccessToken: async (token) => {
            const application = await connections.verify(token, audience);
            return application && authInfoOf(token, connections.resources[audience], application);
          },
        },
        resource: connections.resources[audience],
        resourceName: 'Model Universe',
        authorizationServers: [connections.issuer],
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
