import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  syncTelegramGroups,
  sendTelegram,
  telegramChatId,
  telegramPayload,
} from '../../src/core/server/services/delivery/TelegramClient';

// Order alerts to the staff's Telegram group (owner request 2026-12-02).
describe('telegram order alerts', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('formats the alert with the order button, escaping customer text', () => {
    const payload = telegramPayload('-100123', 'Đơn mới #MU12 · 1.200.000 ₫', ['Khách: An <b>', 'COD'], {
      text: 'Mở đơn hàng',
      url: 'https://modeluniverse.vn/vi/admin/orders/12',
    });
    expect(payload).toMatchObject({
      chat_id: '-100123',
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [[{ text: 'Mở đơn hàng', url: 'https://modeluniverse.vn/vi/admin/orders/12' }]],
      },
    });
    expect(payload.text).toBe('<b>Đơn mới #MU12 · 1.200.000 ₫</b>\nKhách: An &lt;b&gt;\nCOD');
    // Telegram refuses buttons to localhost: the link becomes a line instead.
    const local = telegramPayload('-1', 'T', [], { text: 'Mở', url: 'http://localhost:6050/vi/admin/orders/1' });
    expect(local).not.toHaveProperty('reply_markup');
    expect(local.text).toContain('http://localhost:6050/vi/admin/orders/1');
  });

  it('is off without its token and chat, and never reports the token in an error', async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    expect((await sendTelegram({ chat_id: '-1', text: 'x' })).status).toBe('skipped');
    process.env.TELEGRAM_BOT_TOKEN = 'secret-token';
    process.env.TELEGRAM_CHAT_ID = '-1';
    const refused = await sendTelegram(
      { chat_id: '-1', text: 'x' },
      (async () =>
        new Response(JSON.stringify({ ok: false, description: 'Bad Request: chat not found' }), {
          status: 400,
        })) as typeof fetch,
    );
    expect(refused).toEqual({ status: 'failed', error: 'Telegram 400 Bad Request: chat not found' });
    const down = await sendTelegram({ chat_id: '-1', text: 'x' }, (async () => {
      throw new Error('connect failed https://api.telegram.org/botsecret-token/sendMessage');
    }) as typeof fetch);
    expect(JSON.stringify(down)).not.toContain('secret-token');
    const sent = await sendTelegram(
      { chat_id: '-1', text: 'x' },
      (async () => new Response(JSON.stringify({ ok: true, result: { message_id: 7 } }))) as typeof fetch,
    );
    expect(sent).toEqual({ status: 'sent', providerMessageId: '7' });
  });

  it('links the first group as the main group, then a topic to the group that asks for it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-'));
    process.env.PRIVATE_UPLOAD_DIR = dir;
    process.env.TELEGRAM_BOT_TOKEN = 'secret-token';
    delete process.env.TELEGRAM_CHAT_ID;
    const sent: { chat_id: string; text: string }[] = [];
    const reads: string[] = [];
    let updates: unknown[] = [
      { update_id: 10, message: { chat: { id: 55, type: 'private' }, text: 'hi' } },
      { update_id: 11, message: { chat: { id: -100777, type: 'supergroup', title: 'Nhân viên' }, text: 'chào' } },
    ];
    const fetcher = (async (url: string, init?: RequestInit) => {
      if (String(url).includes('/getUpdates')) {
        reads.push(String(url));
        return new Response(JSON.stringify({ ok: true, result: updates }));
      }
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }));
    }) as typeof fetch;
    try {
      expect(await syncTelegramGroups(fetcher)).toEqual(['main']);
      expect(telegramChatId('orders')).toBe('-100777');
      expect(telegramChatId('shipping')).toBe('-100777');
      expect(sent[0]).toMatchObject({ chat_id: '-100777' });
      expect(sent[0].text).toContain('/ketnoi vanchuyen');
      // A second group asks for shipping alerts; an unknown topic gets the list; read from the next update on.
      updates = [
        {
          update_id: 12,
          message: { chat: { id: -100888, type: 'supergroup' }, text: '/ketnoi@ModelUniverseBot vanchuyen' },
        },
        { update_id: 13, message: { chat: { id: -100999, type: 'group' }, text: '/ketnoi gi-do' } },
      ];
      expect(await syncTelegramGroups(fetcher)).toEqual(['shipping']);
      expect(reads[1]).toContain('offset=12');
      expect(telegramChatId('shipping')).toBe('-100888');
      expect(telegramChatId('orders')).toBe('-100777');
      expect(telegramChatId('payments')).toBe('-100777');
      expect(sent.slice(1).map((message) => message.chat_id)).toEqual(['-100888', '-100999']);
      expect(sent[2].text).toContain('/ketnoi thanhtoan');
      // A pinned group wins.
      process.env.TELEGRAM_CHAT_PAYMENTS = '-1001';
      expect(telegramChatId('payments')).toBe('-1001');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
