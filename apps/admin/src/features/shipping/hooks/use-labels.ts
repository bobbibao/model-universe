import { useToast } from '@mu/ui';
import { openTab } from '../../../lib/utils/new-tab';
import { useWrite } from '../../../hooks/use-write';
import { type LabelSize, labelsPath, printLabels } from '../utils/delivery-writes';

type PrintedBatch = Awaited<ReturnType<typeof printLabels>>;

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
      notify({ tone: 'info', title: 'Chưa có tem của hãng: chỉ vận đơn thật qua SuperAI mới có.' });
    });
    if (!isDone) tab.close();
  };

  return { print, showCarrierLabels, isBusy, problem };
};
