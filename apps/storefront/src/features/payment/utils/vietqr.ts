/** The colours and shapes of the VietQR scheme, for the page and for the picture that is saved. */
export const VIETQR = { red: '#E52F33', darkRed: '#A8192E', navy: '#1A3A8F', green: '#40B04A' } as const;

export const WORDMARK = {
  ...{ width: 210, height: 52 },
  shapes: [
    { path: 'M2 6h15l14 30-7 14z', color: VIETQR.darkRed },
    { path: 'M24 50 45 6h15L38 50z', color: VIETQR.red },
  ],
} as const;

/** The V in the middle of the code. */
export const V_MARK = {
  ...{ size: 60, radius: 10 },
  shapes: [
    { path: 'M10 14h11l11 24-5 10z', color: VIETQR.darkRed },
    { path: 'M27 48 44 14h9L36 48z', color: VIETQR.red },
  ],
} as const;

/** The banks that customers know by a short name, by their NAPAS number. `code` names the logo. */
const BANKS: Readonly<Record<string, IBank>> = {
  '970422': { code: 'MB', short: 'MB', name: 'Ngân hàng TMCP Quân đội' },
  '970436': { code: 'VCB', short: 'VCB', name: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  '970415': { code: 'ICB', short: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam' },
  '970418': { code: 'BIDV', short: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  '970407': { code: 'TCB', short: 'TCB', name: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  '970416': { code: 'ACB', short: 'ACB', name: 'Ngân hàng TMCP Á Châu' },
  '970432': { code: 'VPB', short: 'VPB', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  '970423': { code: 'TPB', short: 'TPB', name: 'Ngân hàng TMCP Tiên Phong' },
};

export interface IBank {
  readonly code: string;
  readonly short: string;
  readonly name: string;
}

export const bankOf = (bin: string | null): IBank | undefined => (bin === null ? undefined : BANKS[bin]);

export const bankLogoOf = ({ code }: IBank): string => `https://cdn.vietqr.io/img/${code}.png`;
