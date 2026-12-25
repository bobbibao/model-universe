import { useToast } from '@mu/ui';
import { openTab } from '../../../lib/utils/new-tab';
import { useWrite } from '../../../hooks/use-write';
import { type LabelSize, labelsPath, printLabels } from '../utils/delivery-writes';

type PrintedBatch = Awaited<ReturnType<typeof printLabels>>;

/** The frame has to stay while the print dialog is open; nobody can tell when it closes. */
const PRINTING_MS = 60_000;

/** Opens the print dialog of the browser over this page. The proxy lets these files into a frame of the shop. */
const printInFrame = (url: string): void => {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0;';
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => {
        frame.remove();
      }, PRINTING_MS);
    } catch {
      frame.remove();
      openTab().show(url);
    }
  };
  document.body.append(frame);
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
