import { answerOf, visitorApi } from '@/lib/api/visitor-api';

const WORKER_URL = '/sw.js';
const ADDRESS = '/api/v1/notifications/push-subscription';

/** `blocked`: the visitor told the browser to refuse; only its own settings change that. */
export type BrowserPushState = 'unsupported' | 'blocked' | 'off' | 'on';

const isSupported = (): boolean =>
  'serviceWorker' in navigator && 'PushManager' in globalThis && 'Notification' in globalThis;

const findSubscription = async (): Promise<PushSubscription | null> => {
  const worker = await navigator.serviceWorker.getRegistration(WORKER_URL);
  return worker ? worker.pushManager.getSubscription() : null;
};

const tellShop = async (subscription: PushSubscription): Promise<void> => {
  const { endpoint, keys = {} } = subscription.toJSON();
  const { p256dh = '', auth = '' } = keys;
  await answerOf(visitorApi().PUT(ADDRESS, { body: { endpoint: endpoint ?? '', keys: { p256dh, auth } } }));
};

/** Whether this browser shows notices. One that does is told to the shop again, for the account that is signed in now. */
export const readBrowserPush = async (): Promise<BrowserPushState> => {
  if (!isSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const subscription = await findSubscription();
  if (!subscription) return 'off';
  await tellShop(subscription);
  return 'on';
};

/** Asks the visitor, so it has to follow a click. */
export const startBrowserPush = async (applicationServerKey: string): Promise<BrowserPushState> => {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  await navigator.serviceWorker.register(WORKER_URL);
  const { pushManager } = await navigator.serviceWorker.ready;
  // One that was made with an older key of the shop cannot be used with the new one.
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await tellShop(subscription);
  return 'on';
};

/** Also when somebody signs out: the next person at this browser must not see the notices. */
export const stopBrowserPush = async (): Promise<void> => {
  const subscription = isSupported() ? await findSubscription() : null;
  if (!subscription) return;
  const { endpoint } = subscription;
  // Without its subscription the browser shows nothing, whatever the shop still knows.
  await subscription.unsubscribe();
  await answerOf(visitorApi().DELETE(ADDRESS, { body: { endpoint } }));
};
