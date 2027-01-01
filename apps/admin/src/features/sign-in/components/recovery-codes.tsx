import { Button } from '@mu/ui';

interface IRecoveryCodesProps {
  readonly codes: readonly string[];
  readonly onDone: () => void;
}

export const RecoveryCodes = ({ codes, onDone }: IRecoveryCodesProps) => (
  <>
    <h1 className="text-xl font-semibold">Lưu các mã khôi phục</h1>
    <p className="text-sm">
      Khi mất điện thoại, mỗi mã giúp bạn đăng nhập một lần. Hãy cất ở nơi an toàn: các mã chỉ hiện lần này.
    </p>
    <ul aria-label="Mã khôi phục" className="grid grid-cols-2 gap-2 rounded-2xl bg-mist-veil p-4 font-mono text-sm">
      {codes.map((code) => (
        <li key={code} className="select-all">
          {code}
        </li>
      ))}
    </ul>
    <Button onClick={onDone} isFullWidth>
      Tôi đã lưu, vào trang quản trị
    </Button>
  </>
);
