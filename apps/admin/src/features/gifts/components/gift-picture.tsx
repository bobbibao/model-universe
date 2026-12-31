import { Icon, Image } from '@mu/ui';

interface IGiftPictureProps {
  readonly imageUrl: string | null;
  readonly alt?: string;
  readonly size?: 'sm' | 'lg';
}

const FRAME_CLASSES: Readonly<Record<'sm' | 'lg', string>> = {
  sm: 'size-10',
  lg: 'size-20',
};

const ICON_SIZES: Readonly<Record<'sm' | 'lg', number>> = {
  sm: 18,
  lg: 28,
};

/** Fixed-size gift thumbnail, or a quiet gift icon when no picture is set. */
export const GiftPicture = ({ imageUrl, alt = '', size = 'sm' }: IGiftPictureProps) => {
  const frame = FRAME_CLASSES[size];
  const trimmed = imageUrl?.trim() ?? '';

  if (trimmed.length > 0) {
    return (
      <Image
        src={trimmed}
        alt={alt}
        fit="contain"
        className="size-full"
        containerClassName={`${frame} shrink-0 rounded-[6px] border border-ivory-line bg-cream-soft dark:border-strokedark dark:bg-boxdark-2`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${frame} inline-flex shrink-0 items-center justify-center rounded-[6px] border border-ivory-line bg-cream-soft text-muted dark:border-strokedark dark:bg-boxdark-2 dark:text-bodydark`}
    >
      <Icon name="gift" size={ICON_SIZES[size]} />
    </span>
  );
};
