const holders = new Set<symbol>();
let paddingBefore = '';

/** Keeps the page still under a dialog. It scrolls again when the last holder lets go, in whatever order they close. */
export const lockPageScroll = ({ keepsScrollbarGap = false } = {}): (() => void) => {
  const holder = Symbol('scroll-lock');
  if (holders.size === 0) {
    paddingBefore = document.body.style.paddingRight;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    if (keepsScrollbarGap && gap > 0) document.body.style.paddingRight = `${gap}px`;
    document.body.style.overflow = 'hidden';
  }
  holders.add(holder);
  return () => {
    if (!holders.delete(holder) || holders.size > 0) return;
    document.body.style.overflow = '';
    document.body.style.paddingRight = paddingBefore;
  };
};

export const isPageScrollLocked = (): boolean => holders.size > 0;
