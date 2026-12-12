import { reviewerName } from '@/shared/public-reviews';
import { productSeoDescription } from '@/shared/seo';

describe('public reviews', () => {
  it('shows a reviewer as the given name and the family initial', () => {
    expect(reviewerName('thái bá cường')).toBe('Cường T.');
    expect(reviewerName('  Nguyễn   An ')).toBe('An N.');
    expect(reviewerName('bao')).toBe('Bao');
    expect(reviewerName('  ')).toBe('Khách hàng');
    expect(reviewerName(null)).toBe('Khách hàng');
  });

  it('puts the buyers rating in the product search snippet only when there are reviews', () => {
    const product = {
      name: 'MNP-XH04 Natra',
      brandName: 'Motor Nuclear',
      scale: '1/100',
      condition: 'new',
    } as Parameters<typeof productSeoDescription>[0];
    expect(productSeoDescription(product, 'vi', '700.000 ₫', { rating: 5, reviewCount: 3 })).toContain(
      '★ 5/5 từ 3 người mua.',
    );
    expect(productSeoDescription(product, 'en', '700,000 ₫', { rating: 4.66, reviewCount: 1 })).toContain(
      'Rated 4.7/5 by 1 buyer.',
    );
    expect(productSeoDescription(product, 'vi', '700.000 ₫', { rating: 0, reviewCount: 0 })).not.toContain('★');
  });
});
