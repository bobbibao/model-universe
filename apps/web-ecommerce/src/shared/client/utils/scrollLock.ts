// One page-scroll lock shared by every dialog, drawer and panel. Each caller holds the lock until it calls the returned
// release; the page scrolls again when the last holder releases, whatever order they close in. (Saving and
// restoring body.style.overflow per component left the page stuck when two of them closed out of order.)
const holders = new Set<symbol>();
let paddingBefore = '';

export const lockPageScroll = ({ keepScrollbarGap = false } = {}) => {
  const holder = Symbol('scroll-lock');
  if (!holders.size) {
    paddingBefore = document.body.style.paddingRight;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    if (keepScrollbarGap && gap > 0) document.body.style.paddingRight = `${gap}px`;
    document.body.style.overflow = 'hidden';
  }
  holders.add(holder);
  return () => {
    if (!holders.delete(holder) || holders.size) return;
    document.body.style.overflow = '';
    document.body.style.paddingRight = paddingBefore;
  };
};

// After a page change nothing should hold the page still unless a dialog is open on the new page.
export const pageScrollLocked = () => holders.size > 0;
