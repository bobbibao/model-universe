export const MENU_KEY = 'admin-menu-narrow';

/** What this browser chose last, known before the first paint, so that the menu does not move when a page opens. */
export const isMenuSavedNarrow = (): boolean => {
  try {
    return globalThis.localStorage.getItem(MENU_KEY) === 'true';
  } catch {
    return false;
  }
};
