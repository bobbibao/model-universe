import { RECIPIENT, SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

/** What customers keep and say: a wishlist, a review of a product they bought, a message to the shop. */
export const engagement: IScenario = {
  name: '14-engagement',
  visitors: ['admin', 'customer', 'stranger'],
  run: async (shop) => {
    const productId = await shop.productId(SKU.deposit);
    await shop.post('stranger', '/api/wishlist', { productId });
    await shop.post('stranger', '/api/wishlist', { productId });
    await shop.post('stranger', '/api/wishlist', { productId: 999_999_999 });
    const wished = (await shop.get('stranger', '/api/wishlist')).number('0.id');
    await shop.send('customer', 'DELETE', `/api/wishlist/${wished}`);
    await shop.send('stranger', 'DELETE', `/api/wishlist/${wished}`);
    await shop.get('stranger', '/api/wishlist');

    const review = { productId, rating: 5, title: 'Đẹp', content: 'Khớp chắc, sơn đều, giao đúng hẹn và đóng gói kỹ.' };
    await shop.post('stranger', '/api/reviews', review);
    await shop.post('customer', '/api/reviews', { ...review, rating: 6 });
    await shop.post('customer', '/api/reviews', review);
    await shop.post('customer', '/api/reviews', review);
    await shop.get('guest', `/api/products/${productId}/reviews`);
    await shop.get('customer', '/api/reviews/mine');

    const message = {
      name: 'Người Mới',
      email: 'nguoi.moi@example.com',
      phone: RECIPIENT.phone,
      message: 'Shop có nhận đặt trước không?',
    };
    await shop.post('guest', '/api/contact', { ...message, email: 'x' });
    await shop.post('guest', '/api/contact', message);
    const inbox = await shop.get('admin', '/api/admin/contacts');
    await shop.put('admin', `/api/admin/contacts/${inbox.number('items.0.id')}/status`, { status: 'HANDLED' });
  },
};
