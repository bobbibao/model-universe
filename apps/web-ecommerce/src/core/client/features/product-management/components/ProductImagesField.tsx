'use client';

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
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslations } from 'next-intl';
import { useEffect, useId } from 'react';
import { useDropzone } from 'react-dropzone';
import ProductImage from '@/components/ProductImage';
import { showToast } from '@/shared/client/utils/toast';
import { addPhotos, type ImageItem, MAX_PHOTOS, PHOTO_TYPES } from '../productPhotos';

interface ProductImagesFieldProps {
  mainImage: ImageItem | null;
  gallery: ImageItem[];
  onMainImageChange: (image: ImageItem | null) => void;
  onGalleryChange: (images: ImageItem[]) => void;
  error?: string;
}

interface PhotoTileProps {
  id: string;
  image: ImageItem;
  label: string;
  isMain: boolean;
  onMakeMain: () => void;
  onRemove: () => void;
}

const PhotoTile = ({ id, image, label, isMain, onMakeMain, onRemove }: PhotoTileProps) => {
  const t = useTranslations('adminProducts');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative aspect-square overflow-hidden rounded border bg-gray-2 dark:bg-meta-4 ${
        isMain ? 'border-2 border-brand-hover' : 'border-stroke dark:border-strokedark'
      } ${isDragging ? 'z-10 opacity-80 shadow-lg' : ''}`}
    >
      <ProductImage src={image.preview} alt={label} sizes="160px" />
      {/* Covers the photo: it is what the mouse, a long press or the keyboard moves. */}
      <div
        {...attributes}
        {...listeners}
        aria-label={label}
        className="absolute inset-0 cursor-grab touch-manipulation select-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-hover active:cursor-grabbing"
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('removeImage', { label })}
        className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-danger"
      >
        ×
      </button>
      {isMain ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-brand-hover py-1.5 text-center text-xs font-medium text-white">
          {t('mainImage')}
        </span>
      ) : (
        <button
          type="button"
          onClick={onMakeMain}
          aria-label={`${t('makeMainImage')}: ${label}`}
          className="absolute inset-x-0 bottom-0 bg-black/60 py-1.5 text-center text-xs text-white hover:bg-black/80"
        >
          {t('makeMainImage')}
        </button>
      )}
    </li>
  );
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest('input:not([type="file"]), textarea, [contenteditable="true"]'));

// All photos of a product in one row of tiles; the first one is the main photo. Photos come in by dropping files
// anywhere on the block, by choosing several at once, or with Ctrl+V.
const ProductImagesField = ({
  mainImage,
  gallery,
  onMainImageChange,
  onGalleryChange,
  error,
}: ProductImagesFieldProps) => {
  const t = useTranslations('adminProducts');
  const fieldId = useId();
  const errorId = `product-image-error-${fieldId}`;
  const photos = mainImage ? [mainImage, ...gallery] : gallery;
  // The same photo can be stored twice on a product, so its address alone does not identify a tile.
  const ids = photos.map(
    (photo, index) =>
      `${photo.preview}#${photos.slice(0, index).filter((earlier) => earlier.preview === photo.preview).length}`,
  );

  const change = (next: ImageItem[]) => {
    onMainImageChange(next[0] ?? null);
    onGalleryChange(next.slice(1));
  };

  const add = (files: File[]) => {
    const result = addPhotos(photos, files);
    if (result.photos.length > photos.length) change(result.photos);
    if (result.wrongType > 0) showToast.warning(t('photosWrongType', { count: result.wrongType }));
    if (result.overLimit > 0) showToast.warning(t('photosOverLimit', { count: result.overLimit, max: MAX_PHOTOS }));
  };

  const { getRootProps, getInputProps, open, isDragActive, rootRef } = useDropzone({
    onDrop: (files) => add(files),
    noClick: true,
    noKeyboard: true,
    noPaste: true,
  });

  // Runs after every render, so that a paste always sees the photos on screen.
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      const block = rootRef.current;
      // Other tabs of the editor stay on the page while hidden; only the block on screen takes the photo.
      if (files.length === 0 || isTyping(event.target) || !block?.checkVisibility()) return;
      if (block.closest('fieldset:disabled')) return;
      event.preventDefault();
      add(files);
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  });

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A long press, so that a finger can still scroll the page over the photos.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) {
      change(arrayMove(photos, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
    }
  };
  const position = (id: string | number) => ids.indexOf(String(id)) + 1;

  return (
    <div
      {...getRootProps({
        className: `rounded border-2 border-dashed p-4 ${
          isDragActive ? 'border-brand-hover bg-brand-hover/10' : 'border-stroke dark:border-strokedark'
        }`,
      })}
    >
      <input {...getInputProps({ accept: PHOTO_TYPES.join(','), 'aria-label': t('addImage') })} />
      <p className="font-medium text-black dark:text-white">
        {t('photos', { count: photos.length, max: MAX_PHOTOS })}
        <span className="form-required" aria-hidden="true">
          {' '}
          *
        </span>
      </p>
      <p className="mb-4 mt-1 text-sm text-body">{t('photosHint')}</p>
      <DndContext
        id={fieldId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: t('photosMoveHelp') },
          announcements: {
            onDragStart: ({ active }) => t('photoPosition', { index: position(active.id) }),
            onDragOver: ({ over }) => (over ? t('photoPosition', { index: position(over.id) }) : undefined),
            onDragEnd: ({ over }) => (over ? t('photoPosition', { index: position(over.id) }) : undefined),
            onDragCancel: ({ active }) => t('photoPosition', { index: position(active.id) }),
          },
        }}
      >
        <SortableContext items={ids} strategy={rectSortingStrategy}>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,9rem)]">
            {photos.map((photo, index) => (
              <PhotoTile
                key={ids[index]}
                id={ids[index]}
                image={photo}
                label={photo === mainImage ? t('mainImage') : t('photo', { index: index + 1 })}
                isMain={photo === mainImage}
                onMakeMain={() => change(arrayMove(photos, index, 0))}
                onRemove={() => change(photos.filter((_, other) => other !== index))}
              />
            ))}
            {photos.length < MAX_PHOTOS && (
              <li className="aspect-square">
                <button
                  type="button"
                  onClick={open}
                  aria-describedby={error ? errorId : undefined}
                  className="flex h-full w-full flex-col items-center justify-center gap-1 rounded border-2 border-dashed border-stroke text-sm text-body hover:border-brand-hover hover:text-brand-hover dark:border-strokedark"
                >
                  <span aria-hidden="true" className="text-2xl">
                    +
                  </span>
                  {t('addImage')}
                </button>
              </li>
            )}
          </ul>
        </SortableContext>
      </DndContext>
      {error && (
        <p id={errorId} role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
};

export default ProductImagesField;
