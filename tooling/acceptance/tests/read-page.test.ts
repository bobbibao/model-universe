import { describe, expect, it } from 'vitest';
import { readPage, readSitemap } from '../src/seo/read-page.ts';

describe('readPage', () => {
  it('reads what the server sent for a search engine', () => {
    const html = `<html><head><title>Zaku &amp; Gouf</title>
      <meta name="description" content="Gi&#225; 1.000 ₫ &quot;new&quot;"/><meta name="robots" content="index, follow"/>
      <link rel="canonical" href="/vi/a"/><link rel="alternate" hrefLang="vi" href="/vi/a"/>
      <link rel="alternate" hrefLang="en" href="/en/a"/><link rel="alternate" type="application/rss+xml" href="/rss"/>
      <script type="application/ld+json">[{"@type":"Product","offers":{"@type":"Offer"}},{"@type":["Store","Shop"]}]</script>
      </head><body><h1 class="x">Zaku <span>II</span></h1><svg><title>icon</title></svg></body></html>`;
    expect(readPage(html)).toEqual({
      canonical: ['/vi/a'],
      hreflang: ['en /en/a', 'vi /vi/a'],
      title: ['Zaku & Gouf'],
      description: ['Giá 1.000 ₫ "new"'],
      robots: ['index, follow'],
      h1: ['Zaku II'],
      jsonLd: ['Offer', 'Product', 'Shop', 'Store'],
    });
  });

  it('reports JSON-LD that nobody can read', () => {
    expect(readPage('<script type="application/ld+json">{oops</script>').jsonLd).toEqual(['invalid JSON']);
  });
});

describe('readSitemap', () => {
  it('lists each page once, translations included', () => {
    const xml = `<url><loc>/vi/a</loc><xhtml:link rel="alternate" hreflang="vi" href="/vi/a" />
      <xhtml:link rel="alternate" hreflang="en" href="/en/a" /></url><url><loc>/vi/b?x=1&amp;y=2</loc></url>`;
    expect(readSitemap(xml)).toEqual(['/vi/a', '/en/a', '/vi/b?x=1&y=2']);
  });
});
