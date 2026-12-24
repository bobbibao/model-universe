import type { components } from '@mu/api-client';

const MESSAGES: Readonly<Record<string, string>> = {
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng.',
  ACCOUNT_LOCKED: 'Tài khoản này đang bị khóa. Hãy liên hệ chủ cửa hàng.',
  BACK_OFFICE_ONLY: 'Tài khoản này không dùng được trang quản trị.',
  WRONG_SECOND_FACTOR: 'Mã không đúng hoặc đã được dùng. Hãy nhập mã mới nhất trong ứng dụng.',
  SECOND_FACTOR_NOT_CONFIGURED: 'Máy chủ chưa cài đặt xác thực hai lớp. Hãy báo người quản lý hệ thống.',
  SECOND_FACTOR_SETUP_NOT_STARTED: 'Phiên cài đặt không còn hiệu lực. Hãy đăng nhập lại từ đầu.',
  TOO_MANY_SIGN_INS: 'Đăng nhập sai quá nhiều lần.',
  TOO_MANY_SECOND_FACTOR_CODES: 'Nhập sai mã quá nhiều lần.',
  TOO_MANY_REQUESTS: 'Có quá nhiều yêu cầu cùng lúc.',
};

const FALLBACK = 'Chưa thực hiện được. Vui lòng thử lại sau ít phút.';

const waitText = (response: Response): string => {
  const seconds = Number(response.headers.get('Retry-After'));
  return seconds > 0 ? ` Hãy thử lại sau ${Math.ceil(seconds / 60)} phút.` : '';
};

/** A refusal of the server; its message is for the person at the screen. */
export class ApiProblem extends Error {
  readonly reason: string | undefined;

  constructor(response: Response, error: components['schemas']['ApiError'] | undefined) {
    super(`${MESSAGES[error?.reason ?? ''] ?? FALLBACK}${waitText(response)}`);
    this.name = 'ApiProblem';
    this.reason = error?.reason;
  }
}

export const problemMessage = (error: unknown): string => {
  if (error instanceof ApiProblem) return error.message;
  // What `fetch` throws when no answer came.
  if (error instanceof TypeError) return 'Không kết nối được với máy chủ. Hãy kiểm tra mạng rồi thử lại.';
  return FALLBACK;
};
