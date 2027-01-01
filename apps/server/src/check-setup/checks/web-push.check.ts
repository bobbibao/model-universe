import { createECDH } from 'node:crypto';
import { checkOf, empty, ok, wrong } from '../check.js';

const ADVICE = 'tạo lại cả cặp bằng web-push generate-vapid-keys (ghi chú trong infra/platform.env.example).';

const publicKeyOf = (privateKey: string): string => {
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(privateKey, 'base64url');
  return pair.getPublicKey('base64url');
};

export const webPushCheck = checkOf({
  title: 'Thông báo trên trình duyệt (VAPID)',
  advice: ADVICE,
  needs: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'],
  whenEmpty: () => empty('Khách không bật được thông báo trên trình duyệt.'),
  run: ({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey }) =>
    publicKeyOf(privateKey) === publicKey
      ? ok('Hai khóa là một cặp.')
      : wrong('Hai khóa không phải một cặp nên không gửi được thông báo nào.', ADVICE),
});
