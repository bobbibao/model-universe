export interface IAllocationLine {
  readonly id: number;
  readonly valueVnd: number;
}

/**
 * Splits an existing whole-VND total over lines without losing a rounding remainder. Stable ids break equal
 * remainders; the shares always sum to the original amount.
 */
export const allocateVnd = (totalVnd: number, lines: readonly IAllocationLine[]): Map<number, number> => {
  if (
    !Number.isSafeInteger(totalVnd) ||
    totalVnd < 0 ||
    !lines.length ||
    new Set(lines.map((line) => line.id)).size !== lines.length ||
    lines.some(
      (line) =>
        !Number.isSafeInteger(line.id) || line.id < 1 || !Number.isSafeInteger(line.valueVnd) || line.valueVnd < 0,
    )
  )
    throw new Error('Invalid whole-VND allocation.');
  const sum = lines.reduce((value, line) => value + BigInt(line.valueVnd), 0n);
  if (BigInt(totalVnd) > sum) throw new Error('Allocation exceeds the original merchandise value.');
  if (sum === 0n) return new Map(lines.map((line) => [line.id, 0]));
  const shares = lines.map((line) => {
    const numerator = BigInt(totalVnd) * BigInt(line.valueVnd);
    return { id: line.id, amountVnd: Number(numerator / sum), remainder: numerator % sum };
  });
  let remainder = totalVnd - shares.reduce((value, share) => value + share.amountVnd, 0);
  shares.sort((a, b) => (a.remainder === b.remainder ? a.id - b.id : a.remainder > b.remainder ? -1 : 1));
  for (const share of shares) if (remainder-- > 0) share.amountVnd++;
  return new Map(shares.map((share) => [share.id, share.amountVnd]));
};
