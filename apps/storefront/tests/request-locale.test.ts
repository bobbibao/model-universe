import { describe, expect, it, vi } from 'vitest';
import requestConfig from '@/i18n/request';

const page = vi.hoisted((): { locale: string | undefined } => ({ locale: 'en' }));
vi.mock('next/root-params', () => ({ locale: () => Promise.resolve(page.locale) }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers({ 'X-NEXT-INTL-LOCALE': 'en' })) }));
vi.mock('next-intl/server', () => ({ getRequestConfig: (config: unknown) => config }));

type Asked = Parameters<typeof requestConfig>[0];
const localeOf = async (locale?: string) => (await requestConfig((locale ? { locale } : {}) as Asked)).locale;

describe('the language of what the server draws', () => {
  it('is that of the address, so an English page links to English pages', async () => {
    expect(await localeOf()).toBe('en');
    page.locale = 'vi';
    expect(await localeOf()).toBe('vi');
  });

  it('is Vietnamese for a language the shop does not speak, unless another one is asked for', async () => {
    page.locale = 'fr';
    expect(await localeOf()).toBe('vi');
    expect(await localeOf('en')).toBe('en');
  });

  it('is that of the address on the 404 page too, which lies in no language', async () => {
    page.locale = undefined;
    expect(await localeOf()).toBe('en');
  });
});
