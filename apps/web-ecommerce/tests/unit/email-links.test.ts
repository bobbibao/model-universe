import { renderVoucherNoticeEmail } from '../../src/core/server/services/mail/EmailTemplate';

describe('links in emails', () => {
  const saved = process.env.SHOP_PUBLIC_URL;
  afterEach(() => {
    process.env.SHOP_PUBLIC_URL = saved;
  });

  it('use the shop address set after the template loaded, and pages that exist', () => {
    process.env.SHOP_PUBLIC_URL = 'https://modeluniverse.vn';
    const html = renderVoucherNoticeEmail({ customerName: 'An', code: 'MU10', description: '10%', expireAt: '31/12' });
    expect(html).toContain('href="https://modeluniverse.vn/vi/cua-hang"');
    expect(html).not.toMatch(/localhost|\/vi\/shop"/);
  });
});
