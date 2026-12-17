/**
 * The shop's receiving bank account for manual transfers, from SHOP_BANK_* (web only). A placeholder account (the
 * development "(demo)" one) is never shown to anyone as somewhere to pay: callers say the shop will send the details.
 */
export function shopBankAccount(): { bankName: string; accountNumber: string; accountHolder: string } | null {
  const bankName = process.env.SHOP_BANK_NAME?.trim(),
    accountNumber = process.env.SHOP_BANK_ACCOUNT?.trim(),
    accountHolder = process.env.SHOP_BANK_HOLDER?.trim();
  return bankName && accountNumber && accountHolder && !/demo/i.test(`${bankName} ${accountHolder}`)
    ? { bankName, accountNumber, accountHolder }
    : null;
}
