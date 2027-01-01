import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RevealText } from '../../../src/atoms/reveal-text';

describe('RevealText', () => {
  it('names the heading in one piece while its words come one after the other', () => {
    render(
      <h1>
        <RevealText text="Chào buổi sáng" startMs={100} />
      </h1>,
    );
    const heading = screen.getByRole('heading', { name: 'Chào buổi sáng' });
    const words = [...heading.querySelectorAll<HTMLElement>('.animate-word')];
    expect(words.map(({ textContent }) => textContent)).toEqual(['Chào', 'buổi', 'sáng']);
    expect(words.map(({ style }) => style.animationDelay)).toEqual(['100ms', '175ms', '250ms']);
  });
});
