import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RevealText } from '../../../src/atoms/reveal-text';

describe('RevealText', () => {
  it('names the heading in one piece, and keeps a Vietnamese letter and its marks together', () => {
    render(
      <h1>
        <RevealText text={'Chào buổi sáng'.normalize('NFD')} />
      </h1>,
    );
    const heading = screen.getByRole('heading', { name: 'Chào buổi sáng'.normalize('NFD') });
    const letters = [...heading.querySelectorAll('.animate-letter')].map(({ textContent }) => textContent);
    expect(letters).toEqual(Array.from('Chàobuổisáng'.normalize('NFC')));
  });
});
