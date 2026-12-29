import type { AuthInfo } from '@modelcontextprotocol/server';
import type { IConnectedApplication } from '../../connections/index.js';

const KEY = 'application';

/** For the tools: who asks, beside what the protocol wants to know of a token. */
export const authInfoOf = (token: string, resource: string, application: IConnectedApplication): AuthInfo => ({
  token,
  clientId: application.clientId,
  scopes: [...application.scopes],
  expiresAt: Math.floor(application.expiresAt.getTime() / 1000),
  resource: new URL(resource),
  extra: { [KEY]: application },
});

export const connectedApplication = (authInfo: AuthInfo | undefined): IConnectedApplication => {
  const application = authInfo?.extra?.[KEY];
  if (!application) throw new Error('A tool of this endpoint needs a verified token.');
  return application as IConnectedApplication;
};
