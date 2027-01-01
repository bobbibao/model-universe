import { wantsStillness } from '@mu/ui';
import { changeAppearance, type IAppearance, isDarkShown, readAppearance } from './appearance';

const REVEAL_MS = 900;
/** The stylesheet holds the two pictures of the page still while the circle opens. */
const REVEAL_CLASS = 'theme-reveal';
let running: ViewTransition | undefined;

/** As far as the corner that lies farthest away. */
const circleAround = (button: Element): readonly [string, string] => {
  const { left, top, width, height } = button.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  return [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`];
};

/**
 * From light to dark, or back, as a circle that opens from the button somebody pressed. At once where nothing changes
 * to the eye, where somebody asked for calm, and in a browser that cannot take a picture of the page.
 */
export const revealTheme = (theme: IAppearance['theme'], button: Element): void => {
  const change = (): void => {
    changeAppearance({ theme });
  };
  const isSameToTheEye = isDarkShown({ theme }) === isDarkShown(readAppearance());
  if (isSameToTheEye || wantsStillness() || typeof document.startViewTransition !== 'function') {
    change();
    return;
  }
  const { documentElement: page } = document;
  const clipPath = [...circleAround(button)];
  page.classList.add(REVEAL_CLASS);
  const transition = document.startViewTransition(change);
  running = transition;
  void transition.ready
    .then(() => {
      page.animate(
        { clipPath },
        {
          duration: REVEAL_MS,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    // Skipped, as in a window nobody sees or by the next press: the change itself is made all the same.
    .catch(() => undefined);
  void transition.finished
    .catch(() => undefined)
    .then(() => {
      if (running === transition) page.classList.remove(REVEAL_CLASS);
    });
};
