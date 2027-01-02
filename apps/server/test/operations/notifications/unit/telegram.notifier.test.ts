import { ConfigService } from '@nestjs/config';
import { afterEach, expect, it, vi } from 'vitest';
import { TelegramNotifier } from '#modules/operations/notifications/infrastructure/telegram/telegram.notifier.js';
import type { Env } from '#platform/config/env.schema.js';

const TOKEN = '123:secret';
const notifier = new TelegramNotifier(new ConfigService<Env, true>({ TELEGRAM_BOT_TOKEN: TOKEN }));
const answer = (body: object, status = 200) => {
  const fetcher = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
  vi.stubGlobal('fetch', fetcher);
  return () => JSON.parse(fetcher.mock.calls[0]?.[1]?.body as string) as Record<string, unknown>;
};
afterEach(() => vi.unstubAllGlobals());

it('escapes what people typed and puts the link on a button', async () => {
  const payload = answer({ ok: true, result: { message_id: 7, chat: { id: -100, title: 'Kho' } } });
  const link = { text: 'Mở đơn hàng', url: 'https://shop.example/admin/orders/5' };
  expect(await notifier.send('-100', { title: 'Đơn <mới>', lines: ['Khách: A & B'], link })).toEqual({
    messageId: '7',
    chatTitle: 'Kho',
  });
  expect(payload()).toMatchObject({
    chat_id: '-100',
    text: '<b>Đơn &lt;mới&gt;</b>\nKhách: A &amp; B',
    reply_markup: { inline_keyboard: [[link]] },
  });
});

it('writes a local address as text, because Telegram refuses such a button', async () => {
  const payload = answer({ ok: true, result: { message_id: 7 } });
  await notifier.send('-100', { title: 'T', lines: [], link: { text: 'Mở', url: 'http://localhost:6050/admin' } });
  expect(payload()).toMatchObject({ text: '<b>T</b>\nhttp://localhost:6050/admin' });
  expect(payload()).not.toHaveProperty('reply_markup');
});

it('counts a message as sent when Telegram does not name the group', async () => {
  answer({ ok: true, result: { message_id: 7 } });
  expect(await notifier.send('-100', { title: 'T', lines: [] })).toEqual({ messageId: '7', chatTitle: '' });
});

it('drops the lines that do not fit instead of cutting one', async () => {
  const payload = answer({ ok: true, result: { message_id: 7 } });
  await notifier.send('-100', { title: 'T', lines: ['&'.repeat(700), '&'.repeat(700), 'ngắn'] });
  expect(payload().text).toBe(`<b>T</b>\n${'&amp;'.repeat(700)}`);
});

it('says why Telegram refused, and never names the token', async () => {
  answer({ ok: false, description: 'Forbidden: bot was kicked' }, 403);
  await expect(notifier.send('-100', { title: 'T', lines: [] })).rejects.toThrow(
    'Telegram refused: 403 Forbidden: bot was kicked',
  );
  vi.stubGlobal('fetch', () => Promise.reject(new Error(`failed: https://api.telegram.org/bot${TOKEN}/sendMessage`)));
  await expect(notifier.send('-100', { title: 'T', lines: [] })).rejects.toThrow(/^Telegram did not answer\.$/);
});

it('reads what groups wrote and marks private chats', async () => {
  const chat = { id: -100, type: 'supergroup', title: 'Kho' };
  answer({
    ok: true,
    result: [
      { update_id: 1, message: { chat, from: { id: 11 }, text: '/ketnoi donhang' } },
      { update_id: 2, my_chat_member: { chat } },
      { update_id: 3, message: { chat: { id: 5, type: 'private' }, text: 'chào' } },
    ],
  });
  expect(await notifier.listUpdates()).toEqual([
    { id: 1, group: { chatId: '-100', title: 'Kho' }, senderId: 11, text: '/ketnoi donhang' },
    { id: 2, group: { chatId: '-100', title: 'Kho' }, senderId: null, text: '' },
    { id: 3, group: null, senderId: null, text: 'chào' },
  ]);
});

it.each([
  [{ status: 'creator' }, true],
  [{ status: 'administrator' }, true],
  [{ status: 'member' }, true],
  [{ status: 'restricted', is_member: true }, true],
  [{ status: 'restricted', is_member: false }, false],
  [{ status: 'left' }, false],
  [{ status: 'kicked' }, false],
])('knows who is in a group: %j', async (result, isMember) => {
  const payload = answer({ ok: true, result });
  expect(await notifier.isMember('-100', 11)).toBe(isMember);
  expect(payload()).toEqual({ chat_id: '-100', user_id: 11 });
});
