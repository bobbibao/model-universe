import { useSyncExternalStore } from 'react';

const THEMES = ['light', 'dark', 'system'] as const;
const PALETTES = ['mist', 'moss', 'dusk', 'clay', 'graphite'] as const;
const TEXT_SIZES = ['small', 'normal', 'large', 'huge'] as const;
const DENSITIES = ['roomy', 'compact'] as const;
const MOTIONS = ['full', 'calm'] as const;
const REMINDERS = ['off', '5', '10', '30'] as const;
/** Percent of the designed corners. */
export const ROUNDNESS = { min: 0, max: 130, step: 10 } as const;

/** How the admin site looks and sounds in this browser. Nobody else sees any of it. */
export interface IAppearance {
  readonly theme: (typeof THEMES)[number];
  readonly palette: (typeof PALETTES)[number];
  readonly textSize: (typeof TEXT_SIZES)[number];
  readonly roundness: number;
  readonly density: (typeof DENSITIES)[number];
  readonly motion: (typeof MOTIONS)[number];
  /** A card in the corner for each new alert. */
  readonly hasAlertCards: boolean;
  /** A tone for each new order. */
  readonly hasOrderSound: boolean;
  /** After how many minutes both come again for what nobody looked at. */
  readonly remindAfter: (typeof REMINDERS)[number];
}

export const DEFAULT_APPEARANCE: IAppearance = {
  theme: 'light',
  palette: 'mist',
  textSize: 'normal',
  roundness: 100,
  density: 'roomy',
  motion: 'full',
  hasAlertCards: true,
  hasOrderSound: true,
  remindAfter: '10',
};

/** The theme stays where browsers have it from before. */
const THEME_KEY = 'color-theme';
const APPEARANCE_KEY = 'admin-appearance';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;
const parse = (text: string | null): unknown => {
  try {
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
};
const oneOf = <TChoice extends string>(choices: readonly TChoice[], value: unknown, otherwise: TChoice): TChoice =>
  choices.find((choice) => choice === value) ?? otherwise;
const flagOf = (value: unknown, otherwise: boolean): boolean => (typeof value === 'boolean' ? value : otherwise);

/** What a browser kept may be old or broken: whatever does not hold is as designed. */
const appearanceOf = (theme: unknown, kept: unknown): IAppearance => {
  const saved = isRecord(kept) ? kept : {};
  const roundness = Number(saved.roundness ?? DEFAULT_APPEARANCE.roundness);
  return {
    theme: oneOf(THEMES, theme, DEFAULT_APPEARANCE.theme),
    palette: oneOf(PALETTES, saved.palette, DEFAULT_APPEARANCE.palette),
    textSize: oneOf(TEXT_SIZES, saved.textSize, DEFAULT_APPEARANCE.textSize),
    roundness:
      roundness >= ROUNDNESS.min && roundness <= ROUNDNESS.max ? Math.round(roundness) : DEFAULT_APPEARANCE.roundness,
    density: oneOf(DENSITIES, saved.density, DEFAULT_APPEARANCE.density),
    motion: oneOf(MOTIONS, saved.motion, DEFAULT_APPEARANCE.motion),
    hasAlertCards: flagOf(saved.hasAlertCards, DEFAULT_APPEARANCE.hasAlertCards),
    hasOrderSound: flagOf(saved.hasOrderSound, DEFAULT_APPEARANCE.hasOrderSound),
    remindAfter: oneOf(REMINDERS, saved.remindAfter, DEFAULT_APPEARANCE.remindAfter),
  };
};

const listeners = new Set<() => void>();
/** Where the browser keeps nothing, a choice holds until the page is closed. */
let unsaved: IAppearance | undefined;
let known: { readonly key: string; readonly appearance: IAppearance } | undefined;

export const readAppearance = (): IAppearance => {
  if (unsaved) return unsaved;
  let [theme, kept]: (string | null)[] = [null, null];
  try {
    [theme, kept] = [localStorage.getItem(THEME_KEY), localStorage.getItem(APPEARANCE_KEY)];
  } catch {
    // Closed storage: as designed.
  }
  const key = `${theme ?? ''} ${kept ?? ''}`;
  if (known?.key !== key) known = { key, appearance: appearanceOf(parse(theme ?? null), parse(kept ?? null)) };
  return known.appearance;
};

const isSystemDark = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;

export const isDarkShown = ({ theme }: Pick<IAppearance, 'theme'>): boolean =>
  theme === 'dark' || (theme === 'system' && isSystemDark());

/** Puts a choice on the page. The stylesheet does the rest; as designed means no mark at all. */
export const applyAppearance = (appearance = readAppearance()): void => {
  const { documentElement: page, body } = document;
  const isDark = isDarkShown(appearance);
  page.classList.toggle('dark', isDark);
  body.classList.toggle('dark', isDark);
  const { palette, textSize, density, motion, roundness } = appearance;
  const marks = { palette, text: textSize, density, motion };
  const designed = {
    palette: DEFAULT_APPEARANCE.palette,
    text: DEFAULT_APPEARANCE.textSize,
    density: DEFAULT_APPEARANCE.density,
    motion: DEFAULT_APPEARANCE.motion,
  };
  for (const mark of ['palette', 'text', 'density', 'motion'] as const)
    if (marks[mark] === designed[mark]) page.removeAttribute(`data-${mark}`);
    else page.setAttribute(`data-${mark}`, marks[mark]);
  if (roundness === DEFAULT_APPEARANCE.roundness) page.style.removeProperty('--round');
  else page.style.setProperty('--round', String(roundness / 100));
};

const tell = (): void => {
  applyAppearance();
  for (const listener of listeners) listener();
};

export const changeAppearance = (change: Partial<IAppearance>): void => {
  const { theme, ...rest } = { ...readAppearance(), ...change };
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(rest));
    unsaved = undefined;
  } catch {
    unsaved = { theme, ...rest };
  }
  tell();
};

const subscribe = (listener: () => void): (() => void) => {
  const system = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : undefined;
  if (listeners.size === 0) {
    // Another tab chose, or the computer went from day to night.
    window.addEventListener('storage', tell);
    system?.addEventListener('change', tell);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener('storage', tell);
    system?.removeEventListener('change', tell);
  };
};

export const useAppearance = (): IAppearance => useSyncExternalStore(subscribe, readAppearance);
