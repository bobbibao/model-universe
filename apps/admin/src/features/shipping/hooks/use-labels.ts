import { useToast } from '@mu/ui';
import { openTab } from '../../../lib/new-tab';
import { useWrite } from '../../../lib/use-write';
import { type LabelSize, labelsPath, printLabels } from '../utils/delivery-writes';

type PrintedBatch = Awaited<ReturnType<typeof printLabels>>;

const printInFrame = (url: string): void => {
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.src = url;
  const cleanup = () => {
    window.setTimeout(() => {
      frame.remove();
    }, 60_000);
  };
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      cleanup();
    } catch {
      frame.remove();
      openTab().show(url);
    }
  };
  document.body.appendChild(frame);
};

/** Prints labels and shows them in a tab of their own. */
export const useLabels = (onChanged: () => Promise<void>) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();

  const print = async (shipmentIds: number[], size: LabelSize): Promise<PrintedBatch | undefined> => {
    const tab = openTab();
    let batch: PrintedBatch | undefined;
    const { isDone } = await write(async () => {
      batch = await printLabels(shipmentIds, size);
      tab.show(labelsPath(batch.id));
      await onChanged();
      notify({ tone: 'success', title: `Đã tạo đợt in #${batch.id} với ${batch.labelCount} nhãn.` });
    });
    if (!isDone && !batch) tab.close();
    return batch;
  };

  const printPdf = (batchId: number): void => {
    printInFrame(labelsPath(batchId));
  };

  /** The carriers draw their own labels, on their own site. */
  const showCarrierLabels = async (find: () => Promise<string | null>): Promise<void> => {
    const tab = openTab();
    const { isDone } = await write(async () => {
      const address = await find();
      if (address) {
        tab.show(address);
        return;
      }
      tab.close();
      notify({ tone: 'info', title: 'Đợt in này không có vận đơn thật (chế độ mô phỏng).' });
    });
    if (!isDone) tab.close();
  };

  return { print, printPdf, showCarrierLabels, isBusy, problem };
};
