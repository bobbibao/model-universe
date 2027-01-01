/** Names of the first shop that the new server says better. Amounts only gain `Vnd`, which needs no entry. */
const RENAMED: Readonly<Record<string, readonly string[]>> = {
  refundToSource: ['isRefundedToSource'],
  prepayments: ['transfers'],
  items: ['lines', 'rows'],
  operations: ['refunds'],
  estimate: ['balance'],
  startDate: ['startsAt'],
  expirationDate: ['expiresAt'],
  requiresClaim: ['isClaimRequired'],
  profitGuard: ['isProfitGuarded'],
  personal: ['isPersonal'],
  verifiedAt: ['ownershipVerifiedAt'],
  doneToday: ['isDoneToday'],
  freeship: ['isFreeship'],
  adminNote: ['note', 'adminNote'],
  handoverVerified: ['isHandoverVerified'],
};

/** The name of a field in an answer of either server. */
export const nameIn = (answer: object, name: string): string | undefined =>
  [name, `${name}Vnd`, ...(RENAMED[name] ?? [])].find((candidate) => candidate in answer);
