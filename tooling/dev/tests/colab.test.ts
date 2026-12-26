import { expect, it } from 'vitest';
import { tunnelArgs } from '../src/colab.ts';

it('brings the models of Colab to this machine only, never to the network it is in', () => {
  const args = tunnelArgs(['127.0.0.1']);
  expect(args.filter((_, index) => args[index - 1] === '-L')).toEqual(['127.0.0.1:6058:127.0.0.1:11434']);
});
