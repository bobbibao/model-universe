import type { paths } from './shop-api.js';

type Report = paths['/api/v1/client-errors']['post']['requestBody']['content']['application/json'];

type PageError = Pick<Report, 'message' | 'code' | 'detail'>;

interface IWatchedPage {
  /** Where the site keeps its own scripts, such as `/_next/`. Errors of browser extensions are not ours to fix. */
  readonly scripts: string;
}

const URL = '/api/v1/client-errors';
const MAX_LENGTH = 4000;
/** Without the letters and digits that look alike. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** What browsers say when the visitor is offline or leaves the page. */
const CONNECTION_LOST = /failed to fetch|load failed|networkerror/i;
const NOT_A_FAULT = new Set(['ApiProblem', 'AbortError']);
const references = new Map<string, string>();

const newReference = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => LETTERS[byte % LETTERS.length]).join('');

/**
 * Tells the shop once about each failure of this page. Answers what the visitor can quote, the same for the same failure,
 * so that staff find the report. Never throws: reporting must not break the page as well.
 */
export const reportPageError = ({ message, code, detail }: PageError): string => {
  const key = `${code ?? ''}|${message}`;
  const known = references.get(key);
  if (known) return known;
  const ref = newReference();
  references.set(key, ref);
  const report = {
    message: message.slice(0, MAX_LENGTH) || 'Unknown error',
    page: globalThis.location.pathname,
    ...(code && { code }),
    ...(detail && { detail: detail.slice(0, MAX_LENGTH) }),
    ref,
  };
  // `keepalive`: it arrives also when the visitor leaves.
  void globalThis
    .fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
      keepalive: true,
    })
    .catch(() => undefined);
  return ref;
};

/** Reports what no code of the page caught. Refusals of the API and lost connections are not faults of the page. */
export const watchPageErrors = ({ scripts }: IWatchedPage): void => {
  globalThis.addEventListener('error', ({ message, filename, lineno, colno, error }: ErrorEvent) => {
    const stack = error instanceof Error ? (error.stack ?? '') : '';
    if (!`${filename}\n${stack}`.includes(scripts)) return;
    reportPageError({ message, code: 'PAGE_ERROR', detail: `${filename}:${lineno}:${colno}\n${stack}` });
  });
  globalThis.addEventListener('unhandledrejection', ({ reason }: PromiseRejectionEvent) => {
    if (!(reason instanceof Error) || NOT_A_FAULT.has(reason.name) || CONNECTION_LOST.test(reason.message)) return;
    if (!reason.stack?.includes(scripts)) return;
    reportPageError({ message: reason.message, code: 'UNHANDLED_REJECTION', detail: reason.stack });
  });
};
