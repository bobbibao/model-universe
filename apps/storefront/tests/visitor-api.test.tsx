import { act, renderHook, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider, useSession } from '@/features/session/components/session-provider';
import { type RefusalTexts, useRefusalText } from '@/hooks/use-refusal-text';
import { getClientMessages } from '@/i18n/messages';
import { answerOf, ApiProblem, ApiTimeoutError, visitorApi } from '@/lib/api/visitor-api';
import { ACCOUNT } from './visitor-api';

const wrapperOf =
  (locale: 'vi' | 'en') =>
  ({ children }: { readonly children: ReactNode }) => (
    <NextIntlClientProvider
      locale={locale}
      messages={getClientMessages(locale, ['refusals'])}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  );

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('visitorApi timeout and status classification', () => {
  it('aborts and throws ApiTimeoutError when a browser request takes 10 seconds', async () => {
    vi.useFakeTimers();
    let isAborted = false;
    vi.stubGlobal(
      'fetch',
      (_target: Request | string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            isAborted = true;
            reject(init.signal?.reason instanceof Error ? init.signal.reason : new Error('aborted'));
          });
          setTimeout(() => {
            resolve(Response.json({ ok: true }));
          }, 10_000);
        }),
    );

    const pending = answerOf(visitorApi().GET('/api/v1/auth/me'));
    const outcome = pending.then(
      () => undefined,
      (error: unknown) => error,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    const error = await outcome;
    expect(error).toBeInstanceOf(ApiTimeoutError);
    expect(isAborted).toBe(true);
  });

  it('keeps the timeout active when headers arrive immediately and the JSON body stalls', async () => {
    vi.useFakeTimers();
    let isAborted = false;
    vi.stubGlobal('fetch', (_target: Request | string, init?: RequestInit) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener('abort', () => {
            isAborted = true;
            controller.error(init.signal?.reason instanceof Error ? init.signal.reason : new Error('aborted'));
          });
          setTimeout(() => {
            if (init?.signal?.aborted) return;
            controller.enqueue(new TextEncoder().encode(JSON.stringify({ user: null })));
            controller.close();
          }, 10_000);
        },
      });
      return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'application/json' } }));
    });

    const outcome = answerOf(visitorApi().GET('/api/v1/auth/me')).then(
      () => undefined,
      (error: unknown) => error,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(isAborted).toBe(true);
    expect(await outcome).toBeInstanceOf(ApiTimeoutError);
  });

  it('forwards caller abort while a response body is still arriving', async () => {
    let isAborted = false;
    let headersSent!: () => void;
    const headersReady = new Promise<void>((resolve) => {
      headersSent = resolve;
    });
    vi.stubGlobal('fetch', (_target: Request | string, init?: RequestInit) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener('abort', () => {
            isAborted = true;
            controller.error(init.signal?.reason instanceof Error ? init.signal.reason : new Error('aborted'));
          });
        },
      });
      headersSent();
      return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'application/json' } }));
    });

    const caller = new AbortController();
    const outcome = answerOf(visitorApi().GET('/api/v1/auth/me', { signal: caller.signal })).then(
      () => undefined,
      (error: unknown) => error,
    );
    await headersReady;
    await Promise.resolve();
    caller.abort();

    expect(isAborted).toBe(true);
    const error = await outcome;
    expect(error).toMatchObject({ name: 'AbortError' });
    expect(error).not.toBeInstanceOf(ApiTimeoutError);
  });

  it('does not cut off a streamed assistant answer after 8 seconds, while keeping caller cancellation', async () => {
    vi.useFakeTimers();
    let isAborted = false;
    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined;
    vi.stubGlobal('fetch', (_target: Request | string, init?: RequestInit) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          streamController = controller;
          init?.signal?.addEventListener('abort', () => {
            isAborted = true;
          });
        },
      });
      return Promise.resolve(
        new Response(stream, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }),
      );
    });

    const caller = new AbortController();
    const stream = await answerOf(
      visitorApi().POST('/api/v1/assistant/chat', {
        body: { message: 'Xin chào' },
        parseAs: 'stream',
        signal: caller.signal,
      }),
    );
    expect(stream).not.toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(isAborted).toBe(false);

    const reader = stream!.getReader();
    const chunk = new TextEncoder().encode('{"type":"reply","answer":"Chào bạn."}\n');
    streamController?.enqueue(chunk);
    const read = await reader.read();
    expect(new TextDecoder().decode(read.value)).toContain('Chào bạn.');

    caller.abort();
    expect(isAborted).toBe(true);
    await reader.cancel();
  });

  it.each([
    [
      'vi',
      'refusals',
      'Cửa hàng phản hồi quá lâu. Vui lòng thử lại.',
      'Thông tin vừa thay đổi. Hãy tải lại trang rồi thử lại.',
      'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 2 phút.',
    ],
    [
      'en',
      'refusals',
      'The shop is taking too long to respond. Please try again.',
      'This information just changed. Reload the page and try again.',
      'Too many requests. Try again in 2 minutes.',
    ],
    [
      'vi',
      'saved.refusals',
      'Cửa hàng phản hồi quá lâu. Vui lòng thử lại.',
      'Thông tin vừa thay đổi. Hãy tải lại trang rồi thử lại.',
      'Có quá nhiều yêu cầu cùng lúc. Hãy thử lại sau 2 phút.',
    ],
    [
      'en',
      'saved.refusals',
      'The shop is taking too long to respond. Please try again.',
      'This information just changed. Reload the page and try again.',
      'Too many requests at once. Try again in 2 minutes.',
    ],
  ] as const)(
    'words timeout, 409, 429, 401, 500 and offline clearly in %s (%s)',
    (locale, namespace: RefusalTexts, timeoutText, conflictText, rateLimitText) => {
      const { result } = renderHook(() => useRefusalText(namespace), { wrapper: wrapperOf(locale) });
      const format = result.current;

      expect(format(new ApiTimeoutError())).toBe(timeoutText);
      expect(format(new ApiProblem(new Response(null, { status: 409 }), undefined))).toBe(conflictText);
      expect(
        format(new ApiProblem(new Response(null, { status: 429, headers: { 'Retry-After': '90' } }), undefined)),
      ).toBe(rateLimitText);
      expect(format(new ApiProblem(new Response(null, { status: 401 }), undefined))).toBe(
        locale === 'vi'
          ? 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.'
          : 'Your session has ended. Please sign in again.',
      );
      expect(format(new ApiProblem(new Response(null, { status: 500 }), undefined))).toBe(
        locale === 'vi'
          ? 'Chưa thực hiện được. Vui lòng thử lại sau ít phút.'
          : 'That did not work. Please try again in a few minutes.',
      );
      expect(format(new TypeError('Failed to fetch'))).toMatch(locale === 'vi' ? /kết nối/i : /connection/i);
    },
  );

  it('treats 401 on /api/v1/auth/me as guest and network failure as failed with the error', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ error: 'No', code: 'unauthorized' }, { status: 401 })),
    );
    const { result, unmount } = renderHook(() => useSession(), { wrapper: SessionProvider });
    await waitFor(() => {
      expect(result.current.status).toBe('guest');
    });
    expect(result.current.error).toBeUndefined();
    unmount();

    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    const second = renderHook(() => useSession(), { wrapper: SessionProvider });
    await waitFor(() => {
      expect(second.result.current.status).toBe('failed');
    });
    expect(second.result.current.error).toBeInstanceOf(TypeError);
  });

  it('ignores stale initial, retry and visibility responses after a newer session check or sign-in', async () => {
    const deferred = () => {
      let resolve!: (response: Response) => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<Response>((done, fail) => {
        resolve = done;
        reject = fail;
      });
      return { promise, resolve, reject };
    };

    const initial = deferred();
    const visibility = deferred();
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls += 1;
      return calls === 1 ? initial.promise : visibility.promise;
    });

    const { result, unmount } = renderHook(() => useSession(), { wrapper: SessionProvider });
    await waitFor(() => {
      expect(calls).toBe(1);
    });
    act(() => {
      result.current.setAccount(ACCOUNT);
    });
    expect(result.current.status).toBe('signed-in');
    expect(result.current.account).toEqual(ACCOUNT);

    await act(async () => {
      initial.resolve(Response.json({ user: null }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(result.current.status).toBe('signed-in');
    expect(result.current.account).toEqual(ACCOUNT);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    const nextAccount = { ...ACCOUNT, id: 8, email: 'khach2@shop.example' };
    act(() => {
      result.current.setAccount(nextAccount);
    });
    await act(async () => {
      visibility.resolve(Response.json({ error: 'No', code: 'unauthorized' }, { status: 401 }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(result.current.status).toBe('signed-in');
    expect(result.current.account).toEqual(nextAccount);
    unmount();

    const retryOne = deferred();
    const retryTwo = deferred();
    let retryCalls = 0;
    vi.stubGlobal('fetch', () => {
      retryCalls += 1;
      if (retryCalls === 1) return Promise.reject(new TypeError('Failed to fetch'));
      return retryCalls === 2 ? retryOne.promise : retryTwo.promise;
    });

    const retried = renderHook(() => useSession(), { wrapper: SessionProvider });
    await waitFor(() => {
      expect(retried.result.current.status).toBe('failed');
    });
    act(() => {
      void retried.result.current.refresh();
      void retried.result.current.refresh();
    });
    await waitFor(() => {
      expect(retryCalls).toBe(3);
    });
    await act(async () => {
      retryTwo.resolve(Response.json({ user: ACCOUNT }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(retried.result.current.status).toBe('signed-in');
    expect(retried.result.current.account).toEqual(ACCOUNT);

    await act(async () => {
      retryOne.reject(new ApiTimeoutError());
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(retried.result.current.status).toBe('signed-in');
    expect(retried.result.current.account).toEqual(ACCOUNT);
  });
});
