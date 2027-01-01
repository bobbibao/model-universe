/** True where somebody asked for less motion, and where nobody can ask: movement made by script then goes to its end. */
export const wantsStillness = (): boolean =>
  typeof window === 'undefined' ||
  document.documentElement.dataset.motion === 'calm' ||
  typeof window.matchMedia !== 'function' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A soft spring: quick away, a little too far, and back to rest. Written out as steps, because a browser draws those by
 * itself and so does not stop on the way while a page builds a chart.
 */
const EASE_SPRING =
  'linear(0, 0.099, 0.301, 0.516, 0.699, 0.836, 0.927, 0.981, 1.01, 1.021, 1.022, 1.019, 1.014, 1.01, 1.006, 1.003, 1)';
const SPRING_MS = 460;

/** Moves something on that spring, or on the plain easing where a browser does not know such steps. */
export const springTo = (element: Element, frames: Keyframe[]): Animation | undefined => {
  if (wantsStillness() || typeof element.animate !== 'function') return undefined;
  try {
    return element.animate(frames, { duration: SPRING_MS, easing: EASE_SPRING });
  } catch {
    return element.animate(frames, { duration: SPRING_MS, easing: EASE_MU });
  }
};

/** The easing of the stylesheet, `--ease-mu`, for what a script moves. */
export const EASE_MU = 'cubic-bezier(0.22, 1, 0.36, 1)';
