import { expect, it } from 'vitest';
import { gpusToTry, isPassing, tunnelArgs } from '../src/colab.ts';

it('brings the models of Colab to this machine only, never to the network it is in', () => {
  const args = tunnelArgs(['127.0.0.1']);
  expect(args.filter((_, index) => args[index - 1] === '-L')).toEqual(['127.0.0.1:6058:127.0.0.1:11434']);
});

it('asks for another GPU when Google has none of the first, and starts with the one that was named', () => {
  expect(gpusToTry()).toEqual(['L4', 'A100', 'T4']);
  expect(gpusToTry('a100')).toEqual(['A100', 'L4', 'T4']);
  expect(() => gpusToTry('H200')).toThrow('H200');
});

it('asks again after a full Google or a broken line, but not without the right to a machine', () => {
  expect(isPassing('[colab] Backend returned HTTP 503 while allocating L4.')).toBe(true);
  expect(isPassing('[colab] Allocation request for L4 timed out.')).toBe(true);
  expect(isPassing('[colab] Allocation refused (precondition failed).')).toBe(true);
  expect(isPassing('[colab] Backend returned HTTP 403: not entitled to L4.')).toBe(false);
});
