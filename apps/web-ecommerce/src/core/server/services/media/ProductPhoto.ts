import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

// The shop's own product photos, as stored: upright, at most 1600 px on the longer edge, in the format the file's
// extension names (default WebP). Photos carry no mark: the shop's logo was stamped on them until 2026-12-02 (owner:
// not needed any more); the clean originals kept privately then are what `restoreCleanPhoto` puts back.

const MAX_EDGE = 1600;
const FORMATS: Record<string, 'webp' | 'jpeg' | 'png'> = {
  '.webp': 'webp',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
};

export async function preparePhoto(input: Buffer, extension = '.webp'): Promise<Buffer> {
  const image = sharp(input)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true });
  const format = FORMATS[extension.toLowerCase()] ?? 'webp';
  return format === 'jpeg'
    ? image.jpeg({ quality: 86, mozjpeg: true }).toBuffer()
    : format === 'png'
      ? image.png().toBuffer()
      : image.webp({ quality: 82 }).toBuffer();
}

// Rewrites a stored public photo in place, prepared as above.
export async function prepareStoredPhoto(publicFile: string): Promise<void> {
  replaceFile(publicFile, await preparePhoto(fs.readFileSync(publicFile), path.extname(publicFile)));
}

// Writes next to the file and swaps it in; on Windows a file the server is reading refuses the swap, so it is then
// overwritten in place.
function replaceFile(file: string, bytes: Buffer) {
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, bytes);
  try {
    fs.renameSync(temporary, file);
  } catch {
    fs.copyFileSync(temporary, file);
    fs.unlinkSync(temporary);
  }
}

// Private storage of the clean originals kept while photos were stamped (PRIVATE_UPLOAD_DIR), by the public file's name.
export const originalsRoot = () =>
  path.join(
    path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), '.private-uploads')),
    'product-originals',
  );
export const originalPath = (publicFile: string) => path.join(originalsRoot(), path.basename(publicFile));

// Puts back the clean photo of a stamped one (from its kept original, prepared as above). The original stays kept.
export async function restoreCleanPhoto(publicFile: string): Promise<'restored' | 'clean'> {
  const original = originalPath(publicFile);
  if (!fs.existsSync(original)) return 'clean';
  replaceFile(publicFile, await preparePhoto(fs.readFileSync(original), path.extname(publicFile)));
  return 'restored';
}
