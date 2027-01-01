import type {
  IPushSender,
  IPushTarget,
  PushMessage,
} from '#modules/operations/notifications/application/deliveries/push-sender.interface.js';

/** Keeps what it was asked to send. */
export class FakePushSender implements IPushSender {
  applicationKey: string | null = 'public-key';
  outcome: 'sent' | 'gone' | 'failing' = 'sent';
  readonly sent: { readonly endpoint: string; readonly message: PushMessage }[] = [];

  send({ endpoint }: IPushTarget, message: PushMessage): Promise<'sent' | 'gone'> {
    if (this.outcome === 'failing') return Promise.reject(new Error('The push service answered 503.'));
    if (this.outcome === 'sent') this.sent.push({ endpoint, message });
    return Promise.resolve(this.outcome);
  }
}
