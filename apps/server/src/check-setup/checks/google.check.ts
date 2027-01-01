import { z } from 'zod';
import { GOOGLE_ENDPOINTS } from '../../modules/customers/identity/infrastructure/google/google-identity.provider.js';
import { ask } from '../ask.js';
import { checkOf, empty, ok, wrong } from '../check.js';

const refusalSchema = z.object({ error: z.string() });

export const googleCheck = checkOf({
  title: 'Đăng nhập bằng Google',
  advice: 'thử lại; nếu vẫn lỗi, chép lại GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET.',
  needs: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  whenEmpty: () => empty('Khách chỉ đăng nhập bằng email và mật khẩu.'),
  run: async ({ GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, SHOP_PUBLIC_URL: shopUrl }) => {
    const callbackUrl = `${shopUrl}/api/auth/google/callback`;
    const answer = await ask(GOOGLE_ENDPOINTS.token, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        code: 'setup-check',
        grant_type: 'authorization_code',
      }),
    });
    const { error } = refusalSchema.parse(await answer.json());
    // Google looks at the client first: only one it knows hears that the code is wrong.
    if (error === 'invalid_grant')
      return ok(`Google nhận ra shop. Nhớ đăng ký địa chỉ trả về ${callbackUrl} ở Google Cloud.`);
    return error === 'redirect_uri_mismatch'
      ? wrong('Địa chỉ trả về chưa được đăng ký.', `thêm ${callbackUrl} vào Authorized redirect URIs ở Google Cloud.`)
      : wrong(`Google từ chối (${error}).`, 'chép lại GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET từ Google Cloud.');
  },
});
