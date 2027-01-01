/** True where somebody asked for less motion, and where nobody can ask: movement made by script then goes to its end. */
export const wantsStillness = (): boolean =>
  typeof window === 'undefined' ||
  document.documentElement.dataset.motion === 'calm' ||
  typeof window.matchMedia !== 'function' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The easing of the stylesheet, `--ease-mu`, for what a script moves. */
export const EASE_MU = 'cubic-bezier(0.22, 1, 0.36, 1)';
