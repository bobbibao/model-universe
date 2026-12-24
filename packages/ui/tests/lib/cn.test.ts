import { describe, expect, it } from 'vitest';
import { cn } from '../../src/lib/index';

describe('cn', () => {
  it('joins strings, arrays, and conditional class maps while ignoring falsy inputs', () => {
    const isActive = true;
    const isDisabled = false;

    expect(
      cn('rounded-card border', ['px-3', null, undefined, false, ''], {
        'bg-brand text-brand-ink': isActive,
        'opacity-50': isDisabled,
      }),
    ).toBe('rounded-card border px-3 bg-brand text-brand-ink');
  });

  it('merges conflicting Tailwind utilities in favor of later arguments', () => {
    expect(cn('px-2 py-1 text-sm', 'px-4 text-lg')).toBe('py-1 px-4 text-lg');
  });

  it('returns an empty string when given no active classes', () => {
    expect(cn()).toBe('');
    expect(cn(undefined, null, false, '')).toBe('');
  });
});
