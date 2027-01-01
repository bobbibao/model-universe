/** Whether something already asks for all attention: a dialog, the menu or the assistant. */
export const hasOpenDialog = (): boolean => document.querySelector('[role="dialog"], dialog[open]') !== null;
