import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PillChoice } from '../../../src/molecules/pill-choice';

const PLACES: Readonly<Record<string, number>> = { Ngày: 0, Tháng: 60, Năm: 120 };

/** The test page draws nothing, so each pill says here where it would stand in a row of 180px. */
const layOut = (): void => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(36);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(180);
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return PLACES[this.textContent] ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
    return this.parentElement;
  });
};

const choiceOf = (pressed: readonly string[], onPick = vi.fn()) => (
  <PillChoice
    label="Theo"
    options={Object.keys(PLACES).map((label) => ({ value: label, label, isPressed: pressed.includes(label) }))}
    onPick={onPick}
  />
);

describe('PillChoice', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lies under the pressed choice at once, and only looks as if it still came from the old one', () => {
    layOut();
    const animate = vi.fn();
    const { rerender } = render(choiceOf(['Ngày']));
    const mark = screen.getByRole('group', { name: 'Theo' }).firstElementChild as HTMLElement;
    Object.assign(mark, { animate });
    expect(mark).toHaveStyle({ left: '0px', opacity: '1' });

    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    rerender(choiceOf(['Năm']));
    expect(mark).toHaveStyle({ left: '120px' });
    expect(animate).toHaveBeenCalledOnce();
    expect(animate.mock.lastCall?.[0]).toMatchObject([
      { transform: 'translate(-120px, 0px) scale(1, 1)' },
      { transform: 'none' },
    ]);

    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    rerender(choiceOf(['Ngày']));
    expect(mark).toHaveStyle({ left: '0px' });
    expect(animate).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();

    rerender(choiceOf([]));
    expect(mark).toHaveStyle({ opacity: '0' });
  });

  it('marks the one somebody pressed when two mean the same days', async () => {
    const onPick = vi.fn();
    render(choiceOf(['Ngày', 'Năm'], onPick));
    const [day, year] = [screen.getByRole('button', { name: 'Ngày' }), screen.getByRole('button', { name: 'Năm' })];
    expect(day).toHaveAttribute('data-marked', 'true');

    await userEvent.click(year);
    expect(onPick).toHaveBeenCalledWith('Năm', expect.any(HTMLButtonElement));
    expect(year).toHaveAttribute('data-marked', 'true');
    for (const button of [day, year]) expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(day).toHaveAttribute('data-marked', 'false');
  });
});
