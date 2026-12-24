import { describe, expect, it } from 'vitest';
import { findGuide, guidesIn } from '@/features/guides/data';
import { faqForService, serviceQuestions } from '@/features/services/data';
import { articleSchema, faqSchema, openingHours, organizationSchema, productSpecifications } from '@/seo/json-ld';
import { SEARCH_DESCRIPTION_CHARS } from '@/seo/metadata';

const base = 'https://modeluniverse.vn';

const GUIDES = guidesIn('vi');

describe('guides', () => {
  it.each(['vi', 'en'])('each guide has its own address, a direct answer and questions to quote (%s)', (locale) => {
    const guides = guidesIn(locale);
    expect(new Set(guides.map((guide) => guide.slug)).size).toBe(GUIDES.length);
    for (const guide of guides) {
      expect(guide.slug).toMatch(/^[a-z0-9-]+$/);
      expect(findGuide(locale, guide.slug)).toBe(guide);
      expect(guide.description.length).toBeLessThanOrEqual(SEARCH_DESCRIPTION_CHARS);
      expect(guide.answer.length).toBeGreaterThan(120);
      expect(guide.sections.length).toBeGreaterThanOrEqual(2);
      expect(guide.questions.length).toBeGreaterThanOrEqual(2);
      expect(guide.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const link of guide.related) expect(link.path).toMatch(/^\/[a-z]/);
    }
  });

  it('has the same guides, links and dates in both languages', () => {
    const shape = (locale: string) =>
      guidesIn(locale).map(({ slug, published, updated, related, questions, sections }) => ({
        slug,
        published,
        updated,
        paths: related.map(({ path }) => path),
        questions: questions.length,
        sections: sections.map(({ list = [], paragraphs }) => [list.length, paragraphs.length]),
      }));
    expect(shape('en')).toEqual(shape('vi'));
  });

  it('links between guides point at guides that exist', () => {
    const paths = [...GUIDES, ...guidesIn('en')].flatMap((guide) => guide.related.map((link) => link.path));
    for (const path of paths.filter((value) => value.startsWith('/huong-dan/'))) {
      expect(findGuide('vi', path.replace('/huong-dan/', ''))).toBeDefined();
    }
  });

  it('never states a price, which would go stale', () => {
    for (const guide of [...GUIDES, ...guidesIn('en')]) {
      expect(JSON.stringify(guide)).not.toMatch(/\d[\d.]*\s?(₫|đ\b|VND|k\b)/);
    }
  });

  it('describes a guide as an Article by the shop, with the answer as its abstract', () => {
    const guide = GUIDES[0];
    expect(guide).toBeDefined();
    if (!guide) return;
    expect(articleSchema(base, 'vi', guide)).toMatchObject({
      '@type': 'Article',
      headline: guide.title,
      abstract: guide.answer,
      url: `${base}/vi/huong-dan/${guide.slug}`,
      dateModified: guide.updated,
      publisher: { '@id': `${base}/#organization` },
    });
  });
});

describe('answers on the service pages', () => {
  it('each service page shows questions from the reviewed list, word for word', () => {
    for (const service of ['sell', 'trade', 'pawn'] as const) {
      const items = faqForService('vi', service);
      expect(items.length).toBeGreaterThanOrEqual(2);
      for (const item of items) {
        expect(serviceQuestions('vi').map((entry) => entry.id)).toContain(item.id);
      }
      expect(faqSchema(items).mainEntity.map((entry) => entry.name)).toEqual(items.map((item) => item.question));
    }
    expect(faqForService('vi', 'pawn')[0]?.id).toBe('pawn-safety');
  });
});

describe('shop and product facts for answer engines', () => {
  it('publishes the opening hours shown on the contact page, and the map', () => {
    expect(openingHours('08:00 – 22:00')).toMatchObject({ opens: '08:00', closes: '22:00' });
    expect(openingHours('08:00 – 22:00').dayOfWeek).toHaveLength(7);
    const shop = organizationSchema(base, 'vi');
    expect(shop.openingHoursSpecification).toMatchObject({ opens: '08:00', closes: '22:00' });
    expect(shop.hasMap).toMatch(/^https:\/\/maps\.google\.com\//);
  });

  it('lists only the specifications a product states', () => {
    const kit = {
      name: 'MNP-XH03',
      brandName: 'Motor Nuclear',
      scale: '1/100',
      condition: 'preowned',
      modelCode: 'MNP-XH03',
    };
    expect(productSpecifications(kit, 'vi')).toEqual([
      { '@type': 'PropertyValue', name: 'Hãng', value: 'Motor Nuclear' },
      { '@type': 'PropertyValue', name: 'Mã sản phẩm', value: 'MNP-XH03' },
      { '@type': 'PropertyValue', name: 'Tỷ lệ', value: '1/100' },
      { '@type': 'PropertyValue', name: 'Tình trạng', value: '2hand' },
    ]);
    expect(productSpecifications({ name: 'Kit', condition: 'new' }, 'en')).toEqual([
      { '@type': 'PropertyValue', name: 'Condition', value: 'New' },
    ]);
  });
});
