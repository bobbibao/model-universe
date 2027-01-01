import { ConfirmDialog } from '@mu/ui';

export interface IRemoval {
  readonly title: string;
  readonly description: string;
  readonly remove: () => Promise<void>;
}

interface IRemoveDialogProps {
  readonly removal: IRemoval | undefined;
  readonly onClose: () => void;
}

export const RemoveDialog = ({ removal, onClose }: IRemoveDialogProps) =>
  removal ? (
    <ConfirmDialog
      isOpen
      onOpenChange={onClose}
      tone="danger"
      title={removal.title}
      description={removal.description}
      confirmLabel="Xóa"
      onConfirm={removal.remove}
    />
  ) : null;
