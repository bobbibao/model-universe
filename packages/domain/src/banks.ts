/** Banks by the BIN of a VietQR code, retrieved 2026-10-28: public identifiers. The short name stands first. */
const BANK_LABELS: Readonly<Record<string, string>> = {
  '970425': 'ABBANK · Ngân hàng TMCP An Bình',
  '970416': 'ACB · Ngân hàng TMCP Á Châu',
  '970405': 'Agribank · Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam',
  '970409': 'BacABank · Ngân hàng TMCP Bắc Á',
  '970438': 'BaoVietBank · Ngân hàng TMCP Bảo Việt',
  '970418': 'BIDV · Ngân hàng TMCP Đầu tư và Phát triển Việt Nam',
  '546034': 'CAKE · TMCP Việt Nam Thịnh Vượng - Ngân hàng số CAKE by VPBank',
  '970444':
    'CBBank · Ngân hàng Thương mại trách nhiệm hữu hạn một thành viên Ngoại thương Công nghệ số (Vietcombank Neo Limited)',
  '422589': 'CIMB · Ngân hàng TNHH MTV CIMB Việt Nam',
  '970446': 'COOPBANK · Ngân hàng Hợp tác xã Việt Nam',
  '970431': 'Eximbank · Ngân hàng TMCP Xuất Nhập khẩu Việt Nam',
  '970437': 'HDBank · Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh',
  '970434': 'IndovinaBank · Ngân hàng TNHH Indovina',
  '668888': 'KBank · Ngân hàng Đại chúng TNHH Kasikornbank',
  '970452': 'KienLongBank · Ngân hàng TMCP Kiên Long',
  '970463': 'KookminHCM · Ngân hàng Kookmin - Chi nhánh Thành phố Hồ Chí Minh',
  '970462': 'KookminHN · Ngân hàng Kookmin - Chi nhánh Hà Nội',
  '970449': 'LPBank · Ngân hàng TMCP Lộc Phát Việt Nam',
  '970422': 'MBBank · Ngân hàng TMCP Quân đội',
  '970414': 'MBV · Ngân hàng TNHH MTV Việt Nam Hiện Đại',
  '971025': 'MoMo · CTCP Dịch Vụ Di Động Trực Tuyến',
  '970426': 'MSB · Ngân hàng TMCP Hàng Hải',
  '971032': 'MVAS · Trung tâm Dịch vụ số Mobifone – Chi nhánh Tổng Công ty viễn thông Mobifone',
  '970428': 'NamABank · Ngân hàng TMCP Nam Á',
  '970419': 'NCB · Ngân hàng TMCP Quốc Dân',
  '970448': 'OCB · Ngân hàng TMCP Phương Đông',
  '970430': 'PGBank · Ngân hàng TMCP Thịnh vượng và Phát triển',
  '970412': 'PVcomBank · Ngân hàng TMCP Đại Chúng Việt Nam',
  '971133': 'PVcomBank Pay · Ngân hàng số PVcomBank',
  '970403': 'Sacombank · Ngân hàng TMCP Sài Gòn Tài Lộc',
  '970400': 'SaigonBank · Ngân hàng TMCP Sài Gòn Công Thương',
  '970429': 'SCB · Ngân hàng TMCP Sài Gòn',
  '970440': 'SeABank · Ngân hàng TMCP Đông Nam Á',
  '970443': 'SHB · Ngân hàng TMCP Sài Gòn - Hà Nội',
  '970424': 'ShinhanBank · Ngân hàng TNHH MTV Shinhan Việt Nam',
  '970407': 'Techcombank · Ngân hàng TMCP Kỹ thương Việt Nam',
  '963388': 'Timo · Ngân hàng số Timo by Ban Viet Bank (Timo by Ban Viet Bank)',
  '970423': 'TPBank · Ngân hàng TMCP Tiên Phong',
  '546035': 'Ubank · TMCP Việt Nam Thịnh Vượng - Ngân hàng số Ubank by VPBank',
  '970441': 'VIB · Ngân hàng TMCP Quốc tế Việt Nam',
  '970427': 'VietABank · Ngân hàng TMCP Việt Á',
  '970433': 'VietBank · Ngân hàng TMCP Việt Nam Thương Tín',
  '970454': 'VietCapitalBank · Ngân hàng TMCP Bản Việt',
  '970436': 'Vietcombank · Ngân hàng TMCP Ngoại Thương Việt Nam',
  '970415': 'VietinBank · Ngân hàng TMCP Công thương Việt Nam',
  '970432': 'VPBank · Ngân hàng TMCP Việt Nam Thịnh Vượng',
  '970457': 'Woori · Ngân hàng TNHH MTV Woori Việt Nam',
  '971101': 'ZaloPay · Ví điện tử ZaloPay',
};

const shortNameOf = (label: string): string => label.split(' · ')[0] ?? label;

/** `null` for a bank this list does not know yet. */
export const bankNameOf = (bin: string | null): string | null => {
  const label = bin === null ? undefined : BANK_LABELS[bin];
  return label === undefined ? null : shortNameOf(label);
};

export interface IBank {
  readonly bin: string;
  readonly name: string;
  /** The short name and the whole one. */
  readonly label: string;
}

/** The banks by name, for whoever chooses where money goes. */
export const BANKS: readonly IBank[] = Object.entries(BANK_LABELS)
  .map(([bin, label]) => ({ bin, name: shortNameOf(label), label }))
  .sort((one, other) => one.name.localeCompare(other.name));
