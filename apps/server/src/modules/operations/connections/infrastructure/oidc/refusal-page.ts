const TEXTS: Readonly<Record<string, string>> = {
  invalid_client: 'Cửa hàng không nhận ứng dụng này.',
  invalid_redirect_uri: 'Địa chỉ nhận kết quả không phải của ứng dụng này.',
};
const OTHERWISE = 'Yêu cầu kết nối không hợp lệ hoặc đã hết hạn.';

/** What a person sees when a sign-in cannot go back to the application. `code` is one of the fixed words of OAuth. */
export const refusalPage = (code: string): string => `<!doctype html>
<html lang="vi">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Không kết nối được | Model Universe</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:28rem;margin:15vh auto;padding:0 1.5rem;color:#0b1220}</style>
<h1>Không kết nối được</h1>
<p>${TEXTS[code] ?? OTHERWISE}</p>
<p>Hãy đóng trang này và kết nối lại từ ứng dụng.</p>
</html>
`;
