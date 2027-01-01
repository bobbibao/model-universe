import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { allocateVnd, depositDueVnd, minimumDepositVnd, upfrontDueVnd } from '../src/index.js';
import { allocationLines, vnd } from './arbitraries.js';

describe('allocateVnd', () => {
  it('splits any affordable total exactly, in whole VND, never above a line', async () => {
    const affordable = allocationLines.chain((lines) =>
      fc.record({
        lines: fc.constant(lines),
        totalVnd: fc.integer({ min: 0, max: lines.reduce((sum, line) => sum + line.valueVnd, 0) }),
      }),
    );
    await fc.assert(
      fc.property(affordable, ({ lines, totalVnd }) => {
        const shares = allocateVnd(totalVnd, lines);
        expect([...shares.values()].reduce((sum, share) => sum + share, 0)).toBe(totalVnd);
        for (const { id, valueVnd } of lines) {
          const share = shares.get(id)!;
          expect(Number.isInteger(share) && share >= 0 && share <= valueVnd).toBe(true);
        }
      }),
    );
  });
});

describe('deposit', () => {
  it('is whole VND, at least 10% of its basis and the floor, and never above the total', async () => {
    await fc.assert(
      fc.property(vnd, vnd, vnd, (totalVnd, basisVnd, floorVnd) => {
        const deposit = depositDueVnd(totalVnd, basisVnd, floorVnd);
        expect(Number.isInteger(deposit)).toBe(true);
        expect(deposit).toBeLessThanOrEqual(totalVnd);
        expect(deposit).toBeGreaterThanOrEqual(Math.min(totalVnd, floorVnd));
        expect(deposit * 10).toBeGreaterThanOrEqual(Math.min(totalVnd * 10, basisVnd));
      }),
    );
  });

  it('is 10% rounded up by less than one VND', async () => {
    await fc.assert(
      fc.property(vnd, (totalVnd) => {
        const excess = minimumDepositVnd(totalVnd) * 10 - totalVnd;
        expect(excess >= 0 && excess < 10).toBe(true);
      }),
    );
  });

  it('is the only amount the deposit plan accepts', async () => {
    await fc.assert(
      fc.property(vnd, vnd, vnd, vnd, (totalVnd, basisVnd, floorVnd, offeredVnd) => {
        const deposit = depositDueVnd(totalVnd, basisVnd, floorVnd);
        expect(upfrontDueVnd('deposit', totalVnd, deposit, basisVnd, floorVnd)).toBe(deposit);
        expect(upfrontDueVnd('deposit', totalVnd, offeredVnd, basisVnd, floorVnd)).toBe(
          offeredVnd === deposit ? deposit : null,
        );
      }),
    );
  });
});
