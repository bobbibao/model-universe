import { Button, Icon } from '@mu/ui';
import { useCopy } from '../../hooks/use-copy';

interface ICopyButtonProps {
  /** What is copied, such as "số điện thoại". */
  readonly name: string;
  readonly text: string;
}

export const CopyButton = ({ name, text }: ICopyButtonProps) => {
  const copy = useCopy();
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`Sao chép ${name}`}
      onClick={() => void copy(text, `Đã sao chép ${name}.`)}
    >
      <Icon name="copy" size={16} />
    </Button>
  );
};
