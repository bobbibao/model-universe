/** Banks by the BIN of a VietQR code, retrieved 2026-10-28: public identifiers. */
const BANK_NAMES: Readonly<Record<string, string>> = {
  '970425': 'ABBANK',
  '970416': 'ACB',
  '970405': 'Agribank',
  '970409': 'BacABank',
  '970438': 'BaoVietBank',
  '970418': 'BIDV',
  '546034': 'CAKE',
  '970444': 'CBBank',
  '422589': 'CIMB',
  '970446': 'COOPBANK',
  '970431': 'Eximbank',
  '970437': 'HDBank',
  '970434': 'IndovinaBank',
  '668888': 'KBank',
  '970452': 'KienLongBank',
  '970463': 'KookminHCM',
  '970462': 'KookminHN',
  '970449': 'LPBank',
  '970422': 'MBBank',
  '970414': 'MBV',
  '971025': 'MoMo',
  '970426': 'MSB',
  '971032': 'MVAS',
  '970428': 'NamABank',
  '970419': 'NCB',
  '970448': 'OCB',
  '970430': 'PGBank',
  '970412': 'PVcomBank',
  '971133': 'PVcomBank Pay',
  '970403': 'Sacombank',
  '970400': 'SaigonBank',
  '970429': 'SCB',
  '970440': 'SeABank',
  '970443': 'SHB',
  '970424': 'ShinhanBank',
  '970407': 'Techcombank',
  '963388': 'Timo',
  '970423': 'TPBank',
  '546035': 'Ubank',
  '970441': 'VIB',
  '970427': 'VietABank',
  '970433': 'VietBank',
  '970454': 'VietCapitalBank',
  '970436': 'Vietcombank',
  '970415': 'VietinBank',
  '970432': 'VPBank',
  '970457': 'Woori',
  '971101': 'ZaloPay',
};

/** `null` for a bank this list does not know yet. */
export const bankNameOf = (bin: string | null): string | null => (bin === null ? null : (BANK_NAMES[bin] ?? null));

/** The banks by name, for whoever chooses where money goes. */
export const BANKS: readonly { readonly bin: string; readonly name: string }[] = Object.entries(BANK_NAMES)
  .map(([bin, name]) => ({ bin, name }))
  .sort((one, other) => one.name.localeCompare(other.name));
