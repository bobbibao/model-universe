/** An application that may ask for a connection. */
export interface IKnownApplication {
  /** The exact address of the document in which the application describes itself (Client ID Metadata Document). */
  readonly clientId: string;
  /** The name people see, whatever the document says. */
  readonly name: string;
  /** Where its sign-in may end: at these hosts, or on the computer of the person, at any free port. */
  readonly returnsTo: 'own-computer' | readonly string[];
}

/** Nobody else is asked for a document, and there is no way to register. */
const KNOWN_APPLICATIONS: readonly IKnownApplication[] = [
  { clientId: 'https://claude.ai/oauth/mcp-oauth-client-metadata', name: 'Claude', returnsTo: ['claude.ai'] },
  { clientId: 'https://claude.ai/oauth/claude-code-client-metadata', name: 'Claude Code', returnsTo: 'own-computer' },
  { clientId: 'https://chatgpt.com/oauth/client.json', name: 'ChatGPT', returnsTo: ['chatgpt.com'] },
];

const OWN_COMPUTER = new Set(['localhost', '127.0.0.1', '[::1]']);

export const findApplication = (clientId: string | undefined): IKnownApplication | undefined =>
  KNOWN_APPLICATIONS.find((application) => application.clientId === clientId);

/** Besides the addresses of its document, which the sign-in compares exactly. */
export const mayReturnTo = ({ returnsTo }: IKnownApplication, address: string): boolean => {
  if (!URL.canParse(address)) return false;
  const { protocol, host, hostname } = new URL(address);
  return returnsTo === 'own-computer'
    ? protocol === 'http:' && OWN_COMPUTER.has(hostname)
    : protocol === 'https:' && returnsTo.includes(host);
};
