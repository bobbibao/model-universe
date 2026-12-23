import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from '@/proxy';

describe('Next.js 16 locale proxy', () => {
  it('permanently redirects bare root / to /vi while preserving query parameters', () => {
    const response = proxy(new NextRequest('https://modeluniverse.vn/?utm_source=test'));
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('https://modeluniverse.vn/vi?utm_source=test');
  });

  it('permanently redirects unprefixed paths to /vi/... with 308 instead of 307', () => {
    const response = proxy(new NextRequest('https://modeluniverse.vn/about?ref=1'));
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('https://modeluniverse.vn/vi/about?ref=1');
  });

  it('passes localized /vi and /en routes through without conflicting Link hreflang headers', () => {
    const response = proxy(new NextRequest('https://modeluniverse.vn/en/cua-hang'));
    expect(response.status).toBe(200);
    expect(response.headers.get('link')).toBeNull();
  });

  it('excludes static files, sitemap, robots, manifest, and llms.txt from matcher', () => {
    expect(config.matcher[0]).toContain('sitemap\\.xml');
    expect(config.matcher[0]).toContain('robots\\.txt');
    expect(config.matcher[0]).toContain('llms\\.txt');
  });
});
