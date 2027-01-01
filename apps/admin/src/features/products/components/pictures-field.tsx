import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Icon, IconButton, Image, useToast } from '@mu/ui';
import { useEffect, useId, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  addPictures,
  type IPicture,
  type IPictures,
  makeMainPicture,
  MAX_PICTURES,
  movePicture,
  PHOTO_TYPES,
  pictureIdsOf,
  pictureListOf,
  picturesFrom,
  removePicture,
} from '../utils/pictures';

const ACCEPTED = PHOTO_TYPES.join(',');
const MOVE_HELP = 'Nhấn phím cách để nhấc ảnh, dùng phím mũi tên để di chuyển, nhấn phím cách lần nữa để đặt xuống.';

interface IPicturesFieldProps {
  readonly pictures: IPictures;
  readonly hasGallery?: boolean;
  readonly onChange: (pictures: IPictures) => void;
  readonly error?: string | undefined;
  readonly isDisabled?: boolean;
}

interface IPhotoTileProps {
  readonly id: string;
  readonly picture: IPicture;
  readonly label: string;
  readonly isMain: boolean;
  readonly onMakeMain: () => void;
  readonly onRemove: () => void;
}

interface IPasteReceiver {
  readonly getBlock: () => HTMLElement | null;
  readonly isDisabled: () => boolean;
  readonly onFiles: (files: readonly File[]) => void;
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    Boolean(target.closest('input:not([type="file"]), textarea, [contenteditable]:not([contenteditable="false"])')));

const isBlockVisible = (block: HTMLElement): boolean => {
  if (!block.isConnected) return false;
  if (typeof block.checkVisibility === 'function') return block.checkVisibility();
  return !block.closest('[hidden]');
};

const canTakePaste = (block: HTMLElement | null, isDisabled: boolean): boolean => {
  if (isDisabled || !block || !isBlockVisible(block)) return false;
  if (block.closest('fieldset:disabled, [inert], [aria-hidden="true"]')) return false;
  const dialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].filter(
    isBlockVisible,
  );
  if (dialogs.length > 0 && !dialogs.some((dialog) => dialog.contains(block))) return false;
  return true;
};

const pasteReceivers: IPasteReceiver[] = [];

const handleDocumentPaste = (event: ClipboardEvent): void => {
  const files = [...(event.clipboardData?.files ?? [])];
  if (files.length === 0 || isTyping(event.target)) return;
  // Walk from newest to oldest so a photo block inside an open modal takes the paste before the page behind it.
  for (let index = pasteReceivers.length - 1; index >= 0; index -= 1) {
    const receiver = pasteReceivers[index];
    if (receiver && canTakePaste(receiver.getBlock(), receiver.isDisabled())) {
      event.preventDefault();
      receiver.onFiles(files);
      return;
    }
  }
};

const ReadOnlyTile = ({
  picture,
  label,
  isMain,
}: {
  readonly picture: IPicture;
  readonly label: string;
  readonly isMain: boolean;
}) => (
  <li
    className={`relative aspect-square overflow-hidden rounded-control bg-fill dark:bg-meta-4 ${
      isMain ? 'border-2 border-brand dark:border-brand-glow' : 'border border-admin-line dark:border-strokedark'
    }`}
  >
    <Image src={picture.url} alt={label} fit="contain" className="size-full" containerClassName="size-full" />
    {isMain ? (
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-brand py-1.5 text-center text-xs font-medium text-brand-ink">
        Ảnh chính
      </span>
    ) : null}
  </li>
);

const PhotoTile = ({ id, picture, label, isMain, onMakeMain, onRemove }: IPhotoTileProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative aspect-square overflow-hidden rounded-control bg-fill dark:bg-meta-4 ${
        isMain ? 'border-2 border-brand dark:border-brand-glow' : 'border border-admin-line dark:border-strokedark'
      } ${isDragging ? 'z-10 opacity-80 shadow-mu-md' : ''}`}
    >
      <Image src={picture.url} alt={label} fit="contain" className="size-full" containerClassName="size-full" />
      {/* Covers the photo: it is what the mouse, a long press or the keyboard moves. */}
      <div
        {...attributes}
        {...listeners}
        aria-label={label}
        className="absolute inset-0 cursor-grab touch-manipulation select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand active:cursor-grabbing dark:focus-visible:outline-brand-glow"
      />
      <IconButton
        aria-label={`Xóa ${label}`}
        shape="circle"
        className="absolute top-1 right-1 z-10 md:size-8 md:min-h-8! md:min-w-8! border border-admin-line bg-surface/90 text-ink hover:border-danger hover:bg-danger hover:text-white dark:border-strokedark dark:bg-boxdark/90 dark:text-white dark:hover:border-danger dark:hover:bg-danger"
        onClick={onRemove}
      >
        <Icon name="close" size={16} />
      </IconButton>
      {isMain ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-brand py-1.5 text-center text-xs font-medium text-brand-ink">
          Ảnh chính
        </span>
      ) : (
        <button
          type="button"
          onClick={onMakeMain}
          aria-label={`Đặt làm ảnh chính: ${label}`}
          className="absolute inset-x-0 bottom-0 z-10 flex cursor-pointer max-md:min-h-11 md:min-h-8 items-center justify-center bg-navy-950/75 px-2 text-xs font-medium text-white transition-colors hover:bg-navy-950/90 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand dark:bg-navy-950/85 dark:hover:bg-navy-950"
        >
          Đặt làm ảnh chính
        </button>
      )}
    </li>
  );
};

/** One block for all product photos (main + up to 10 more). Files upload when the product is saved. */
export const PicturesField = ({
  pictures,
  onChange,
  error,
  isDisabled = false,
  hasGallery = true,
}: IPicturesFieldProps) => {
  const { notify } = useToast();
  const fieldId = useId();
  const errorId = `product-pictures-error-${fieldId}`;
  const limit = hasGallery ? MAX_PICTURES : 1;
  const photos = pictureListOf(pictures);
  const ids = pictureIdsOf(photos);

  const update = (next: readonly IPicture[]): void => {
    onChange(picturesFrom(next));
  };

  const add = (files: readonly File[]): void => {
    const result = addPictures(hasGallery ? photos : [], hasGallery ? files : files.slice(0, 1));
    if (result.pictures.length > (hasGallery ? photos.length : 0)) update(result.pictures);
    if (result.wrongType > 0) {
      notify({
        tone: 'warning',
        title: `Bỏ qua ${result.wrongType} tệp vì không phải ảnh JPG, PNG hoặc WebP.`,
      });
    }
    if (result.overLimit > 0) {
      notify({
        tone: 'warning',
        title: `Bỏ qua ${result.overLimit} ảnh vì mỗi sản phẩm có tối đa ${MAX_PICTURES} ảnh.`,
      });
    }
  };

  const { getRootProps, getInputProps, open, isDragActive, rootRef } = useDropzone({
    onDrop: (files) => {
      if (isDisabled || rootRef.current.closest('fieldset:disabled')) return;
      add(files);
    },
    disabled: isDisabled,
    multiple: hasGallery,
    noClick: true,
    noKeyboard: true,
    noPaste: true,
  });

  const latestAdd = useRef(add);
  latestAdd.current = add;
  const latestDisabled = useRef(isDisabled);
  latestDisabled.current = isDisabled;

  useEffect(() => {
    const receiver: IPasteReceiver = {
      getBlock: () => rootRef.current,
      isDisabled: () => latestDisabled.current,
      onFiles: (files) => {
        latestAdd.current(files);
      },
    };
    if (pasteReceivers.length === 0) {
      document.addEventListener('paste', handleDocumentPaste);
    }
    pasteReceivers.push(receiver);
    return () => {
      const index = pasteReceivers.indexOf(receiver);
      if (index >= 0) pasteReceivers.splice(index, 1);
      if (pasteReceivers.length === 0) {
        document.removeEventListener('paste', handleDocumentPaste);
      }
    };
  }, [rootRef]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A long press, so that a finger can still scroll the page over the photos.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent): void => {
    if (isDisabled || rootRef.current.closest('fieldset:disabled')) return;
    if (!over || active.id === over.id) return;
    const next = movePicture(photos, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    if (next !== photos) update(next);
  };

  const position = (id: string | number): number => ids.indexOf(String(id)) + 1;

  if (isDisabled) {
    return (
      <div className="rounded-control border border-admin-line bg-cream/40 p-4 dark:border-strokedark dark:bg-boxdark-2/40">
        <p className="text-sm font-medium text-ink dark:text-white">
          {hasGallery ? 'Ảnh sản phẩm' : 'Ảnh'} ({photos.length}/{limit})
          <span className="text-danger" aria-hidden="true">
            {' '}
            *
          </span>
        </p>
        {photos.length > 0 ? (
          <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,9rem)]">
            {photos.map((picture, index) => (
              <ReadOnlyTile
                key={ids[index]}
                picture={picture}
                label={index === 0 ? 'Ảnh chính' : `Ảnh ${index + 1}`}
                isMain={index === 0}
              />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-muted dark:text-bodydark">Chưa có ảnh.</p>
        )}
      </div>
    );
  }

  return (
    <div
      {...getRootProps({
        className: `rounded-control border-2 border-dashed p-4 transition-colors ${
          isDragActive
            ? 'border-brand bg-brand-soft/40 dark:border-brand-glow dark:bg-brand/15'
            : 'border-admin-line bg-cream/50 dark:border-strokedark dark:bg-boxdark-2/40'
        }`,
      })}
    >
      <input {...getInputProps({ accept: ACCEPTED, 'aria-label': 'Thêm ảnh' })} />
      <p className="text-sm font-medium text-ink dark:text-white">
        {hasGallery ? 'Ảnh sản phẩm' : 'Ảnh'} ({photos.length}/{limit})
        <span className="text-danger" aria-hidden="true">
          {' '}
          *
        </span>
      </p>
      <p className="mt-1 mb-4 text-xs text-ink-muted dark:text-bodydark">
        {hasGallery
          ? 'Kéo thả nhiều ảnh vào đây, bấm Thêm ảnh, hoặc copy ảnh rồi nhấn Ctrl+V. Kéo ảnh để đổi thứ tự, ảnh đầu tiên là ảnh chính.'
          : 'Kéo thả hoặc dán một ảnh vào đây.'}
      </p>
      <DndContext
        id={fieldId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: MOVE_HELP },
          announcements: {
            onDragStart: ({ active }) => `Ảnh ở vị trí ${position(active.id)}`,
            onDragOver: ({ over }) => (over ? `Ảnh ở vị trí ${position(over.id)}` : undefined),
            onDragEnd: ({ over }) => (over ? `Ảnh ở vị trí ${position(over.id)}` : undefined),
            onDragCancel: ({ active }) => `Ảnh ở vị trí ${position(active.id)}`,
          },
        }}
      >
        <SortableContext items={[...ids]} strategy={rectSortingStrategy}>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,9rem)]">
            {photos.map((picture, index) => (
              <PhotoTile
                key={ids[index]}
                id={ids[index] ?? String(index)}
                picture={picture}
                label={index === 0 ? 'Ảnh chính' : `Ảnh ${index + 1}`}
                isMain={index === 0}
                onMakeMain={() => {
                  update(makeMainPicture(photos, index));
                }}
                onRemove={() => {
                  update(removePicture(photos, index));
                }}
              />
            ))}
            {photos.length < limit ? (
              <li className="aspect-square">
                <button
                  type="button"
                  onClick={open}
                  aria-describedby={error ? errorId : undefined}
                  aria-invalid={error ? true : undefined}
                  className="flex h-full min-h-11 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-control border border-dashed border-admin-line bg-surface/80 px-2 text-xs font-medium text-ink-muted transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-form-strokedark dark:bg-meta-4/60 dark:text-bodydark dark:hover:border-brand-glow dark:hover:bg-brand/15 dark:hover:text-brand-glow"
                >
                  <Icon name="plus" size={20} />
                  <span>Thêm ảnh</span>
                </button>
              </li>
            ) : null}
          </ul>
        </SortableContext>
      </DndContext>
      {error ? (
        <p id={errorId} role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
};
