import { Button, Icon, IconButton, Image } from '@mu/ui';
import { type ChangeEvent, type ReactNode, useId } from 'react';
import { type IPicture, type IPictures, pictureOf } from '../utils/pictures';

const MAX_GALLERY = 10;
const ACCEPTED = 'image/jpeg,image/png,image/webp';

interface IPicturesFieldProps {
  readonly pictures: IPictures;
  readonly onChange: (pictures: IPictures) => void;
  readonly error?: string | undefined;
  readonly isDisabled?: boolean;
  /** Without one, the only picture may also be left out. */
  readonly hasGallery?: boolean;
}

const Thumbnail = ({
  picture,
  label,
  onRemove,
}: {
  readonly picture: IPicture;
  readonly label: string;
  readonly onRemove?: () => void;
}) => (
  <div className="relative size-28 overflow-hidden rounded-control border border-ivory-line bg-fill dark:border-strokedark">
    <Image src={picture.url} alt={label} fit="contain" className="size-full" containerClassName="size-full" />
    {onRemove ? (
      <IconButton
        aria-label={`Bỏ ${label.toLocaleLowerCase('vi')}`}
        className="absolute top-0 right-0 bg-surface/90 dark:bg-boxdark/90"
        onClick={onRemove}
      >
        <Icon name="close" size={16} />
      </IconButton>
    ) : null}
  </div>
);

const FilePicker = ({
  label,
  isMultiple = false,
  onPick,
  children,
}: {
  readonly label: string;
  readonly isMultiple?: boolean;
  readonly onPick: (files: readonly File[]) => void;
  readonly children: ReactNode;
}) => {
  const id = useId();
  return (
    <Button asChild variant="secondary" size="sm">
      <label
        htmlFor={id}
        className="cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
      >
        {children}
        <input
          id={id}
          type="file"
          accept={ACCEPTED}
          multiple={isMultiple}
          aria-label={label}
          className="sr-only"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            onPick([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
      </label>
    </Button>
  );
};

/** The files are uploaded when the product is saved. */
export const PicturesField = ({
  pictures: { main, gallery },
  onChange,
  error,
  isDisabled = false,
  hasGallery = true,
}: IPicturesFieldProps) => (
  <div className="flex flex-col gap-6">
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium">
        {hasGallery ? 'Ảnh chính' : 'Ảnh'}
        {hasGallery ? <span className="text-danger"> *</span> : null}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        {main ? (
          <Thumbnail
            picture={main}
            label="Ảnh chính"
            {...(!hasGallery && {
              onRemove: () => {
                onChange({ main: null, gallery });
              },
            })}
          />
        ) : null}
        {isDisabled ? null : (
          <FilePicker
            label={main ? 'Đổi ảnh chính' : 'Chọn ảnh chính'}
            onPick={([file]) => {
              if (file) onChange({ main: pictureOf(file), gallery });
            }}
          >
            {main ? 'Đổi ảnh' : 'Chọn ảnh'}
          </FilePicker>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
    {hasGallery ? (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">
          Các ảnh phụ ({gallery.length}/{MAX_GALLERY})
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {gallery.map((picture, index) => (
            <Thumbnail
              key={picture.url}
              picture={picture}
              label={`Ảnh phụ ${index + 1}`}
              {...(!isDisabled && {
                onRemove: () => {
                  onChange({ main, gallery: gallery.filter((other) => other !== picture) });
                },
              })}
            />
          ))}
          {!isDisabled && gallery.length < MAX_GALLERY ? (
            <FilePicker
              label="Thêm ảnh phụ"
              isMultiple
              onPick={(files) => {
                onChange({ main, gallery: [...gallery, ...files.map(pictureOf)].slice(0, MAX_GALLERY) });
              }}
            >
              Thêm ảnh
            </FilePicker>
          ) : null}
        </div>
      </div>
    ) : null}
  </div>
);
