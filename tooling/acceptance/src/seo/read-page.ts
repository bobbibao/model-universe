/** What a search engine reads on a page. */
export interface ISeoFacts {
  readonly canonical: readonly string[];
  /** `language url`, sorted. */
  readonly hreflang: readonly string[];
  readonly title: readonly string[];
  readonly description: readonly string[];
  readonly robots: readonly string[];
  readonly h1: readonly string[];
  /** Every `@type` in the page's JSON-LD, nested ones included, sorted. */
  readonly jsonLd: readonly string[];
}

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0' };

const decode = (html: string): string =>
  html.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (entity, hex?: string, decimal?: string, name?: string) => {
    if (name) return NAMED[name] ?? entity;
    return String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal));
  });

const textOf = (html: string): string =>
  decode(html.replace(/<!--[^]*?-->|<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

const attributesOf = (tag: string): Record<string, string> =>
  Object.fromEntries(
    [...tag.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, name = '', double, single]) => [
      name.toLowerCase(),
      decode(double ?? single ?? ''),
    ]),
  );

const typesOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(typesOf);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => (key === '@type' ? [item].flat().map(String) : typesOf(item)));
};

const jsonLdTypes = (content: string): string[] => {
  try {
    return typesOf(JSON.parse(content));
  } catch {
    return ['invalid JSON'];
  }
};

/** Reads the HTML as it leaves the server: a crawler may not run scripts. */
export const readPage = (html: string): ISeoFacts => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([^]*?)<\/script>/gi)];
  const visible = html.replace(/<(script|style|template|noscript|svg)\b[^]*?<\/\1>/gi, '');
  const tags = (name: string) =>
    [...visible.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map(([tag]) => attributesOf(tag));
  const texts = (name: string) =>
    [...visible.matchAll(new RegExp(`<${name}\\b[^>]*>([^]*?)</${name}>`, 'gi'))].map(([, content = '']) =>
      textOf(content),
    );
  const meta = (name: string) =>
    tags('meta')
      .filter((tag) => tag.name?.toLowerCase() === name)
      .map(({ content = '' }) => content);
  const links = tags('link');
  return {
    canonical: links.filter(({ rel }) => rel === 'canonical').map(({ href = '' }) => href),
    hreflang: links
      .filter(({ rel, hreflang }) => rel === 'alternate' && hreflang)
      .map(({ hreflang = '', href = '' }) => `${hreflang} ${href}`)
      .sort(),
    title: texts('title'),
    description: meta('description'),
    robots: meta('robots'),
    h1: texts('h1'),
    jsonLd: scripts
      .filter(([, attributes = '']) => attributesOf(attributes).type === 'application/ld+json')
      .flatMap(([, , content = '']) => jsonLdTypes(content))
      .sort(),
  };
};

/** The pages of a sitemap, in every language it names. */
export const readSitemap = (xml: string): string[] => {
  const addresses = [...xml.matchAll(/<loc>([^<]+)<\/loc>|\bhreflang="[^"]*"\s+href="([^"]+)"/g)];
  return [...new Set(addresses.map(([, page, translation]) => decode(page ?? translation ?? '').trim()))];
};
