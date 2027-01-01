import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ICheck } from '../../../src/check-setup/check.js';
import { googleCheck } from '../../../src/check-setup/checks/google.check.js';
import { mailCheck, ordersMailCheck } from '../../../src/check-setup/checks/mail.check.js';
import { payosCheck, payosPayoutCheck } from '../../../src/check-setup/checks/payos.check.js';
import { openmapCheck, superAiCheck } from '../../../src/check-setup/checks/shipping.check.js';
import { telegramBotCheck, telegramGroupsCheck } from '../../../src/check-setup/checks/telegram.check.js';
import {
  adminAddressCheck,
  agentServerCheck,
  shopAddressCheck,
} from '../../../src/check-setup/checks/website.check.js';
import { runChecks } from '../../../src/check-setup/run-checks.js';
import { readSettings } from '#platform/config/read-settings.js';
import { startFakeInternet } from '#test/fakes/fake-internet.js';
import { signPayouts } from '#test/fakes/payos-signature.js';
import { startSmtpServer } from '#test/fakes/smtp.server.js';

// The outside systems, answered by servers of this test: what is asked, and what the owner reads about the answer.

let internet: Awaited<ReturnType<typeof startFakeInternet>>;
beforeAll(async () => {
  internet = await startFakeInternet();
});
afterAll(() => {
  internet.close();
});
beforeEach(() => {
  internet.reset();
  vi.stubGlobal('fetch', internet.fetch);
});
afterEach(() => vi.unstubAllGlobals());

const asked = () => internet.received.map(({ route }) => route);
/** The line of one check. */
const look = async (check: ICheck, variables: NodeJS.ProcessEnv = {}): Promise<string> => {
  const lines: string[] = [];
  const reading = readSettings({ SHOP_PUBLIC_URL: 'https://shop.example', ...variables });
  await runChecks([check], reading, (line) => lines.push(line));
  return lines[0]!;
};

describe('Telegram', () => {
  const TELEGRAM_BOT_TOKEN = '123:secret';
  const api = `POST api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;

  it('names the bot, and looks at every group without writing to it', async () => {
    internet.answer(`${api}/getMe`, { body: { ok: true, result: { username: 'shop_bot' } } });
    internet.answer(`${api}/getChat`, { body: { ok: true, result: { title: 'Kho' } } });
    expect(await look(telegramBotCheck, { TELEGRAM_BOT_TOKEN })).toMatch(/^ĐẠT .*@shop_bot/);
    const groups = { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID: '-1001', TELEGRAM_CHAT_SYSTEM: '-1002' };
    expect(await look(telegramGroupsCheck, groups)).toMatch(/^ĐẠT .*2 nhóm/);
    expect(asked()).toEqual([`${api}/getMe`, `${api}/getChat`, `${api}/getChat`]);
    expect(internet.received.slice(1).map(({ body }) => body)).toEqual(['{"chat_id":"-1001"}', '{"chat_id":"-1002"}']);
  });

  it('tells a wrong token and a group without the bot', async () => {
    internet.answer(`${api}/getMe`, { status: 401, body: { ok: false, description: 'Unauthorized' } });
    internet.answer(`${api}/getChat`, { status: 400, body: { ok: false, description: 'chat not found' } });
    const bot = await look(telegramBotCheck, { TELEGRAM_BOT_TOKEN });
    expect(bot).toMatch(/^LỖI .*401 Unauthorized.*@BotFather/);
    const groups = await look(telegramGroupsCheck, { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ORDERS: '-1' });
    expect(groups).toMatch(/^LỖI .*TELEGRAM_CHAT_ORDERS .*chat not found/);
    expect(bot + groups).not.toContain('123:secret');
    expect(await look(telegramGroupsCheck, { TELEGRAM_BOT_TOKEN })).toMatch(/^BỎ TRỐNG .*\/ketnoi/);
  });
});

describe('payOS', () => {
  const keys = { PAYOS_CLIENT_ID: 'client-1', PAYOS_API_KEY: 'key-1', PAYOS_CHECKSUM_KEY: 'checksum-1' };
  const payout = {
    REFUND_PAYOUT_WAY: 'payos',
    PAYOS_PAYOUT_CLIENT_ID: 'client-2',
    PAYOS_PAYOUT_API_KEY: 'key-2',
    PAYOS_PAYOUT_CHECKSUM_KEY: 'checksum-2',
  };
  const unknownOrder = `GET api-merchant.payos.vn/v2/payment-requests/${Number.MAX_SAFE_INTEGER}`;

  it('asks for an order nobody has, and says that the checksum key is not proved', async () => {
    internet.answer(unknownOrder, { body: { code: '101', desc: 'Mã thanh toán không tồn tại' } });
    expect(await look(payosCheck, keys)).toMatch(/^LƯU Ý .*PAYOS_API_KEY đúng.*PAYOS_CHECKSUM_KEY chỉ thử được/);
    expect(asked()).toEqual([unknownOrder]);
    expect(internet.received[0]!.headers).toMatchObject({ 'x-client-id': 'client-1', 'x-api-key': 'key-1' });
  });

  it.each([
    [{ status: 401, body: { code: '401', desc: 'Unauthorized' } }, 'Unauthorized'],
    [{ body: { code: '214', desc: 'Cổng thanh toán không tồn tại' } }, 'Cổng thanh toán'],
    [{ status: 503 }, '503'],
  ])('does not take another refusal for a proof: %o', async (answer, words) => {
    internet.answer(unknownOrder, answer);
    const line = await look(payosCheck, keys);
    expect(line).toMatch(/^LỖI /);
    expect(line).toContain(words);
  });

  it('looks at the payout account only when refunds are paid through it', async () => {
    expect(await look(payosPayoutCheck)).toMatch(/^BỎ TRỐNG /);
    expect(await look(payosPayoutCheck, { ...payout, REFUND_PAYOUT_WAY: 'manual' })).toMatch(/^ĐẠT .*không dùng/);
    expect(await look(payosPayoutCheck, { REFUND_PAYOUT_WAY: 'payos' })).toMatch(/^LỖI /);
    expect(asked()).toEqual([]);
    expect(await look(payosPayoutCheck, payout)).toMatch(/^LỖI .*IPv4/);
    expect(asked()).toEqual(['GET api-merchant.payos.vn/v1/payouts']);
  });

  it('believes only an answer signed with the checksum key of the payouts', async () => {
    const page = { payouts: [], pagination: { limit: 2, offset: 0, total: 0, count: 0, hasMore: false } };
    const route = 'GET api-merchant.payos.vn/v1/payouts';
    const body = { code: '00', desc: 'success', data: page };
    internet.answer(route, { body, headers: { 'x-signature': signPayouts(page, 'checksum-2') } });
    expect(await look(payosPayoutCheck, payout)).toMatch(/^ĐẠT /);
    internet.answer(route, { body, headers: { 'x-signature': signPayouts(page, 'another key') } });
    expect(await look(payosPayoutCheck, payout)).toMatch(/^LỖI /);
  });
});

describe('SuperAI and Openmap', () => {
  const areas = { body: { error: false, message: '', data: [{ code: '01', name: 'Hà Nội' }] } };
  const warehouse = {
    code: 'WH-1',
    name: 'Kho',
    phone: null,
    address: '',
    formatted_address: '1 Hàng Bài',
    commune_name: '',
    district_name: '',
    province_name: 'Hà Nội',
    status: '1',
  };
  const warehouses = { body: { error: false, message: '', data: { warehouses: [warehouse] } } };
  const token = { SUPERAI_TOKEN: 'carrier-token' };

  it('proves the token with a list, and says when waybills are made up', async () => {
    internet.answer('GET api.superai.vn/v1/platform/areas/provinces', areas);
    internet.answer('GET api.superai.vn/v1/platform/warehouses', warehouses);
    expect(await look(superAiCheck, token)).toMatch(/^LƯU Ý .*simulate/);
    expect(await look(superAiCheck, { ...token, SUPERAI_ORDER_MODE: 'live' })).toMatch(/^ĐẠT .*live/);
    expect(new Set(asked().map((route) => route.split(' ')[0]))).toEqual(new Set(['GET']));
  });

  it('tells the words of SuperAI about a wrong token', async () => {
    internet.answer('GET api.superai.vn/v1/platform/areas/provinces', areas);
    internet.answer('GET api.superai.vn/v1/platform/warehouses', {
      body: { error: true, message: 'Token carrier-token không hợp lệ', data: null },
    });
    expect(await look(superAiCheck, token)).toMatch(/^LỖI .*Token \*\*\* không hợp lệ/);
  });

  it('searches one address at Openmap', async () => {
    const route = 'GET mapapis.openmap.vn/v1/autocomplete';
    const key = { OPENMAP_API_KEY: 'search-key' };
    expect(await look(openmapCheck, key)).toMatch(/^LỖI .*404/);
    internet.answer(route, {
      body: { predictions: [{ description: 'Hồ Hoàn Kiếm, Hoàn Kiếm, Hà Nội', place_id: 'p1' }] },
    });
    expect(await look(openmapCheck, key)).toMatch(/^LƯU Ý .*OPENMAP_MAP_KEY/);
    expect(await look(openmapCheck, { ...key, OPENMAP_MAP_KEY: 'map-key' })).toMatch(/^ĐẠT /);
    expect(new Set(asked())).toEqual(new Set([route]));
  });
});

describe('Google', () => {
  const client = { GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'google-secret' };
  it.each([
    ['invalid_grant', /^ĐẠT .*https:\/\/shop\.example\/api\/auth\/google\/callback/],
    ['invalid_client', /^LỖI .*invalid_client.*GOOGLE_CLIENT_SECRET/],
    ['redirect_uri_mismatch', /^LỖI .*Authorized redirect URIs/],
  ])('reads the refusal of a made-up code: %s', async (error, line) => {
    internet.answer('POST oauth2.googleapis.com/token', { status: 400, body: { error } });
    expect(await look(googleCheck, client)).toMatch(line);
  });
});

describe('the addresses', () => {
  it('opens the shop, the admin site and the agent server', async () => {
    internet.answer('GET shop.example/api/health/ready', {});
    internet.answer('GET admin.shop.example/', { redirectTo: 'https://admin.shop.example/admin/' });
    internet.answer('GET admin.shop.example/admin/', {});
    internet.answer('GET agent:2026/health', {});
    expect(await look(shopAddressCheck)).toMatch(/^ĐẠT /);
    expect(await look(adminAddressCheck)).toMatch(/^ĐẠT /);
    expect(await look(agentServerCheck, { AGENT_SERVER_URL: 'http://agent:2026' })).toMatch(/^ĐẠT /);
    expect(await look(agentServerCheck)).toMatch(/^BỎ TRỐNG /);
  });

  it('is content with the admin site inside the shop, and says that its own host is still to come', async () => {
    internet.answer('GET admin.shop.example/', {});
    internet.answer('GET shop.example/admin/', {});
    expect(await look(adminAddressCheck)).toMatch(/^LƯU Ý .*shop\.example\/admin\//);
  });

  it('wants an admin site with an address of its own there and nowhere else', async () => {
    const ADMIN_PUBLIC_URL = 'https://admin.example';
    expect(await look(adminAddressCheck, { ADMIN_PUBLIC_URL })).toMatch(/^LỖI .*admin\.example chưa mở/);
    internet.answer('GET admin.example/', { redirectTo: 'https://admin.example/admin/' });
    internet.answer('GET admin.example/admin/', {});
    expect(await look(adminAddressCheck, { ADMIN_PUBLIC_URL })).toMatch(/^ĐẠT .*admin\.example/);
    internet.answer('GET shop.example/admin/', {});
    expect(await look(adminAddressCheck, { ADMIN_PUBLIC_URL })).toMatch(/^LỖI .*shop\.example\/admin\/ vẫn mở/);
  });

  it('tells a shop that is down, is not https, or whose admin host shows the shop', async () => {
    internet.answer('GET admin.shop.example/', {});
    expect(await look(shopAddressCheck)).toMatch(/^LỖI .*404/);
    expect(await look(adminAddressCheck)).toMatch(/^LỖI .*đều chưa mở/);
    expect(await look(shopAddressCheck, { SHOP_PUBLIC_URL: 'http://shop.example' })).toMatch(/^LỖI .*https/);
    expect(await look(agentServerCheck, { AGENT_SERVER_URL: 'http://agent:2026' })).toMatch(/^LỖI .*404/);
  });
});

describe('the mailboxes', () => {
  const authorities = getCACertificates();
  let smtp: Awaited<ReturnType<typeof startSmtpServer>>;
  let host: NodeJS.ProcessEnv;
  beforeAll(async () => {
    smtp = await startSmtpServer({ 'shop@shop.example': 'right-1', 'orders@shop.example': 'right-2' });
    setDefaultCACertificates([...authorities, smtp.certificate]);
    host = { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.port) };
  });
  afterAll(() => {
    setDefaultCACertificates(authorities);
    smtp.close();
  });

  it('signs in to both and sends nothing', async () => {
    const general = { ...host, SMTP_USER: 'shop@shop.example', SMTP_PASS: 'right-1' };
    expect(await look(mailCheck, general)).toMatch(/^ĐẠT /);
    const orders = { ...general, SMTP_ORDERS_USER: 'orders@shop.example', SMTP_ORDERS_PASS: 'right-2' };
    expect(await look(ordersMailCheck, orders)).toMatch(/^ĐẠT /);
    expect(smtp.commands.filter((command) => command === 'AUTH')).toHaveLength(2);
    expect(smtp.commands).not.toContain('MAIL');
  });

  it('tells a wrong password without repeating it, and a server that is not there', async () => {
    const line = await look(mailCheck, { ...host, SMTP_USER: 'shop@shop.example', SMTP_PASS: 'wrong-password' });
    expect(line).toMatch(/^LỖI .*535 Wrong password \*\*\*/);
    const elsewhere = { SMTP_HOST: '127.0.0.1', SMTP_PORT: '1', SMTP_USER: 'a', SMTP_PASS: 'b' };
    expect(await look(mailCheck, elsewhere)).toMatch(/^LỖI .*ECONNREFUSED/);
    expect(await look(mailCheck)).toMatch(/^BỎ TRỐNG /);
    expect(await look(ordersMailCheck)).toMatch(/^BỎ TRỐNG /);
  });
});
