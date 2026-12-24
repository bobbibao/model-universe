import { QRCodeSVG } from 'qrcode.react';

interface ISetupGuideProps {
  readonly secret: string;
  readonly uri: string;
}

export const SetupGuide = ({ secret, uri }: ISetupGuideProps) => (
  <div className="flex flex-col gap-4 text-sm">
    <p>
      Trang quản trị cần thêm một lớp bảo vệ. Mở ứng dụng xác thực trên điện thoại (Google Authenticator, 1Password…) và
      quét mã này.
    </p>
    <div className="self-center rounded-card border border-line bg-white p-3">
      <QRCodeSVG value={uri} size={176} title="Mã QR để thêm Model Universe vào ứng dụng xác thực" />
    </div>
    <p>
      Không quét được? Nhập khóa này vào ứng dụng: <code className="font-semibold break-all select-all">{secret}</code>
    </p>
  </div>
);
