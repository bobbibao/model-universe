import UploadApi from '@/core/client/api/Upload';

// An image that is either already stored (url) or selected locally and waiting to be uploaded (file).
export interface ImageItem {
  url?: string;
  file?: File;
  preview: string;
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
// One main photo and ten more (ProductService refuses an eleventh additional photo).
export const MAX_PHOTOS = 11;
// The upload endpoint takes ten files of 5 MB at a time; smaller groups keep each request short on a slow line.
const FILES_PER_UPLOAD = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
// The server stores photos at 1600 px at most, so shrinking a large one to this loses nothing visible.
const MAX_EDGE = 2400;

export const imageFromUrl = (url: string): ImageItem => ({ url, preview: url });

const imageFromFile = (file: File): ImageItem => ({ file, preview: URL.createObjectURL(file) });

// Adds the files after the photos already there, in file-name order (1, 2, 10), and counts what could not be added.
export const addPhotos = (photos: ImageItem[], files: File[]) => {
  const usable = files
    .filter((file) => PHOTO_TYPES.includes(file.type))
    .sort((first, second) => first.name.localeCompare(second.name, 'vi', { numeric: true }));
  const added = usable.slice(0, Math.max(0, MAX_PHOTOS - photos.length));
  return {
    photos: [...photos, ...added.map(imageFromFile)],
    wrongType: files.length - usable.length,
    overLimit: usable.length - added.length,
  };
};

// A camera photo over the server's size limit is made smaller first. One the browser cannot read is sent as it is, so
// that the server explains what is wrong with it.
const withinSizeLimit = async (file: File): Promise<File> => {
  if (file.size <= MAX_FILE_BYTES) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
    // A browser that cannot write WebP answers with a PNG; the type goes along with the bytes.
    return blob ? new File([blob], file.name, { type: blob.type }) : file;
  } catch {
    return file;
  }
};

// Uploads the pending files and returns the final URLs in the same order, or undefined if an upload failed.
export const uploadPendingImages = async (items: ImageItem[]): Promise<string[] | undefined> => {
  const pending = items.flatMap((item) => (item.file ? [item.file] : []));
  const uploaded: string[] = [];
  for (let start = 0; start < pending.length; start += FILES_PER_UPLOAD) {
    const files = await Promise.all(pending.slice(start, start + FILES_PER_UPLOAD).map(withinSizeLimit));
    const urls = await UploadApi.uploadImages(files);
    if (!urls) return undefined;
    uploaded.push(...urls);
  }
  let next = 0;
  return items.map((item) => (item.file ? uploaded[next++] : (item.url as string)));
};
