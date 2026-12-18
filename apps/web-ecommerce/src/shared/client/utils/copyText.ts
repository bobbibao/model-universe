import { showToast } from './toast';

// Copies text and tells the user how it went. The clipboard can be missing (plain http, old browsers) or refused
// (permissions, an iframe), and a copy button that silently does nothing leaves the customer pasting stale text into
// their banking app, so a failure always says so and asks them to copy by hand.
export async function copyText(
  value: string,
  messages: { done: string; failed: string },
  options: { quietSuccess?: boolean } = {},
): Promise<boolean> {
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(value);
    if (!options.quietSuccess) showToast.success(messages.done);
    return true;
  } catch {
    showToast.warning(messages.failed);
    return false;
  }
}
