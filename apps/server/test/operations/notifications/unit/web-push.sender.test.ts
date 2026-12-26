import { createECDH, randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import webPush from 'web-push';
import { WebPushSender } from '#modules/operations/notifications/infrastructure/web-push/web-push.sender.js';
import type { Env } from '#platform/config/env.schema.js';

const { publicKey, privateKey } = webPush.generateVAPIDKeys();
const senderWith = (keys: Partial<Env>) =>
  new WebPushSender(new ConfigService<Env, true>({ SHOP_PUBLIC_URL: 'http://localhost:6050', ...keys }));
const sender = senderWith({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey });

const browserKey = createECDH('prime256v1').generateKeys('base64url');
const target = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/secret-address',
  publicKey: browserKey,
  authSecret: randomBytes(16).toString('base64url'),
};
const message = { title: 'Đơn MU5 đang giao', url: 'https://shop.example/vi/account/notifications' };
const answerWith = (statusCode: number) =>
  vi
    .spyOn(webPush, 'sendNotification')
    .mockRejectedValue(new webPush.WebPushError('Received unexpected response code', statusCode, {}, '', ''));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Web Push', () => {
  it('signs and encrypts what the push service gets', async () => {
    const send = vi.spyOn(webPush, 'sendNotification').mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    expect(await sender.send(target, message)).toBe('sent');
    const [subscription, payload, options] = send.mock.calls[0] ?? [];
    if (!subscription || payload === null || !options) throw new Error('Nothing was sent.');
    const { headers, body } = webPush.generateRequestDetails(subscription, payload, options);
    expect(headers.Authorization).toMatch(/^vapid t=/);
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(String(body)).not.toContain('MU5');
  });

  it('knows a browser that is gone from a service that fails', async () => {
    answerWith(410);
    expect(await sender.send(target, message)).toBe('gone');
    answerWith(503);
    await expect(sender.send(target, message)).rejects.toThrow('The push service answered 503.');
  });

  it('is off without keys', async () => {
    const off = senderWith({});
    expect(off.applicationKey).toBeNull();
    await expect(off.send(target, message)).rejects.toThrow('not configured');
  });
});
