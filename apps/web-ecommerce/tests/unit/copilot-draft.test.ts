import {
  COPILOT_DRAFT_KEY,
  loadCopilotDraft,
  saveCopilotDraft,
} from '../../src/core/client/features/agent-console/utils/copilotDraft';

// The copilot's unsent question is kept across admin pages (the header launcher and the floating launcher are
// separate components), and dropped once sent or cleared.
const memoryStore = () => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    items,
  };
};

describe('copilot draft', () => {
  it('keeps a typed question for the next launcher and returns it unchanged', () => {
    const store = memoryStore();
    saveCopilotDraft('Doanh thu tháng này thế nào?', store);
    expect(store.items.get(COPILOT_DRAFT_KEY)).toBe('Doanh thu tháng này thế nào?');
    expect(loadCopilotDraft(store)).toBe('Doanh thu tháng này thế nào?');
  });

  it('forgets the draft once it is sent or emptied', () => {
    const store = memoryStore();
    saveCopilotDraft('Tồn kho cũ', store);
    saveCopilotDraft('', store);
    expect(loadCopilotDraft(store)).toBe('');
    saveCopilotDraft('Tồn kho cũ', store);
    saveCopilotDraft('   ', store);
    expect(store.items.has(COPILOT_DRAFT_KEY)).toBe(false);
  });

  it('never throws when the browser blocks storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(loadCopilotDraft(blocked)).toBe('');
    expect(() => saveCopilotDraft('Câu hỏi', blocked)).not.toThrow();
    expect(loadCopilotDraft(null)).toBe('');
  });
});
