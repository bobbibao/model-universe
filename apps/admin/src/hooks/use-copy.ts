import { useToast } from '@mu/ui';

/** Puts a text on the clipboard and says so. */
export const useCopy = (): ((text: string, copied: string) => Promise<void>) => {
  const { notify } = useToast();
  return async (text, copied) => {
    try {
      await navigator.clipboard.writeText(text);
      notify({ tone: 'success', title: copied });
    } catch {
      notify({ tone: 'danger', title: 'Trình duyệt chưa cho phép sao chép.' });
    }
  };
};
