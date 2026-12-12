'use client';

// Owner rule of 2026-12-12: customers never see a technical error. Every error toast passes through
// `customerSafeMessage`; a message that looks technical (a provider's wording, a field name, a stack trace, a raw HTTP
// failure) is replaced with a friendly one carrying a short reference, and the original is reported to the shop
// (POST /api/client-errors -> SystemIncidentService -> admin alert and Telegram "system" group). Staff pages (/admin)
// keep the real message, since staff are the ones who fix it.

const TECHNICAL = [
  /\b(superai|payos|ghn|ghtk|viettel ?post|sequelize|postgres|axios|fetch failed|econn\w*|etimedout|socket hang up)\b/i,
  /\b(typeerror|referenceerror|syntaxerror|rangeerror|internal server error|undefined|null)\b/i,
  /request failed with status code/i,
  /\b[a-z]+_[a-z0-9_]+\b/, // snake_case field names such as province_code
  /\bat [\w$.<>]+ \(/, // a stack frame
  /[{}[\]<>]/, // raw JSON or markup
];
export const looksTechnical = (message: string) => TECHNICAL.some((pattern) => pattern.test(message));

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newRef = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => ALPHABET[byte % ALPHABET.length]).join('');

const onStaffPage = () => /^\/(vi|en)\/admin(\/|$)/.test(window.location.pathname);
const english = () => document.documentElement.lang === 'en';

const reported = new Set<string>();
// Sends one report per distinct message per page view; never throws and never shows anything.
export const reportClientError = (report: { message: string; code?: string; detail?: string; ref?: string }) => {
  try {
    const key = `${report.code ?? ''}|${report.message}`;
    if (reported.has(key)) return;
    reported.add(key);
    const body = JSON.stringify({ ...report, page: window.location.pathname + window.location.search });
    if (!navigator.sendBeacon?.('/api/client-errors', new Blob([body], { type: 'application/json' })))
      void fetch('/api/client-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => undefined);
  } catch {
    // Reporting must never break the page.
  }
};

export const friendlyMessage = (ref: string) =>
  english()
    ? `We could not complete this just now. The shop has been notified; please try again in a moment (ref. ${ref}).`
    : `Hệ thống chưa xử lý được yêu cầu này. Shop đã nhận được thông báo, bạn vui lòng thử lại sau ít phút (mã ${ref}).`;

// The message a customer may see for this error text.
export const customerSafeMessage = (message: string) => {
  if (typeof window === 'undefined' || onStaffPage() || !looksTechnical(message)) return message;
  const ref = newRef();
  reportClientError({ message, code: 'TECHNICAL_MESSAGE', ref });
  return friendlyMessage(ref);
};

// Page crashes and unhandled promise failures are reported (not shown): the shop learns about them without the
// customer having to describe them. Installed once by ToastProvider.
let installed = false;
export const installClientErrorReporting = () => {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => {
    // Resource load failures (an image, a script from an extension) carry no message; only real script errors count.
    if (!event.message || /^Script error\.?$/.test(event.message)) return;
    // Only the shop's own bundles count: code a browser extension injects into the page (it reports the page itself as
    // its file, e.g. a structured-data reader failing on our JSON-LD) is not ours to fix.
    const stack = (event.error as Error)?.stack ?? '';
    if (!`${event.filename ?? ''}\n${stack}`.includes('/_next/')) return;
    reportClientError({
      message: event.message,
      code: 'PAGE_ERROR',
      detail: `${event.filename ?? ''}:${event.lineno ?? ''}:${event.colno ?? ''}\n${(event.error as Error)?.stack ?? ''}`,
    });
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as { message?: string; isAxiosError?: boolean; stack?: string } | undefined;
    // Failed API calls were already handled (and reported by the server when technical).
    if (reason?.isAxiosError) return;
    reportClientError({
      message: reason?.message ?? String(event.reason),
      code: 'UNHANDLED_REJECTION',
      detail: reason?.stack,
    });
  });
};
