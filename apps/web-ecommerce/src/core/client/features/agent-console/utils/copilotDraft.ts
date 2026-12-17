// The copilot's unsent question survives a page change: the launcher is a different component on pages with an inline
// launcher (the header) and on the other pages (the floating button), so the draft cannot live in component state alone.
// It is kept for the browser tab only (sessionStorage) and dropped once sent.
export const COPILOT_DRAFT_KEY = 'admin-copilot-draft';

type DraftStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const browserStore = (): DraftStore | null => {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null; // storage blocked (private mode, strict cookie settings): the draft simply is not kept
  }
};

export function loadCopilotDraft(store: DraftStore | null = browserStore()): string {
  try {
    return store?.getItem(COPILOT_DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveCopilotDraft(value: string, store: DraftStore | null = browserStore()): void {
  try {
    if (value.trim()) store?.setItem(COPILOT_DRAFT_KEY, value);
    else store?.removeItem(COPILOT_DRAFT_KEY);
  } catch {
    // a full or blocked storage only loses the draft, never the typing
  }
}
