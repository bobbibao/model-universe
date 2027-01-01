/** Moves the page at once for who asked for less motion. */
export const scrollBehavior = (): ScrollBehavior =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/** Below this width the open request is above the list, out of sight of who tapped it. */
const NARROW = '(max-width: 1023px)';

export const scrollToDetail = (id: string): void => {
  if (matchMedia(NARROW).matches) document.getElementById(id)?.scrollIntoView({ block: 'start' });
};
