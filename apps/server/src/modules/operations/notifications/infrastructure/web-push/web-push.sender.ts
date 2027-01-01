import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import webPush from 'web-push';
import type { Env } from '#platform/config/env.schema.js';
import type { IPushSender, IPushTarget, PushMessage } from '../../application/deliveries/push-sender.interface.js';

const TIMEOUT_MS = 10_000;
/** A notice nobody saw for a day is in the inbox anyway. */
const KEPT_SECONDS = 86_400;
const GONE = [404, 410];

/** Web Push with the VAPID keys of the shop; off without them. */
@Injectable()
export class WebPushSender implements IPushSender {
  readonly applicationKey: string | null;
  private readonly privateKey: string | undefined;
  private readonly subject: string;

  constructor(config: ConfigService<Env, true>) {
    const applicationKey: string | undefined = config.get('VAPID_PUBLIC_KEY', { infer: true });
    this.applicationKey = applicationKey ?? null;
    this.privateKey = config.get('VAPID_PRIVATE_KEY', { infer: true });
    // The push services want to know whom to ask, and take no `http:` address.
    this.subject = config.get('SHOP_PUBLIC_URL', { infer: true }).replace(/^http:/, 'https:');
  }

  async send({ endpoint, publicKey, authSecret }: IPushTarget, message: PushMessage): Promise<'sent' | 'gone'> {
    if (this.applicationKey === null || this.privateKey === undefined) throw new Error('Web Push is not configured.');
    try {
      await webPush.sendNotification(
        { endpoint, keys: { p256dh: publicKey, auth: authSecret } },
        JSON.stringify(message),
        {
          vapidDetails: { subject: this.subject, publicKey: this.applicationKey, privateKey: this.privateKey },
          TTL: KEPT_SECONDS,
          timeout: TIMEOUT_MS,
        },
      );
      return 'sent';
    } catch (error) {
      if (!(error instanceof webPush.WebPushError)) throw error;
      if (GONE.includes(error.statusCode)) return 'gone';
      // Its own message does not say what happened.
      throw new Error(`The push service answered ${String(error.statusCode)}.`, { cause: error });
    }
  }
}
