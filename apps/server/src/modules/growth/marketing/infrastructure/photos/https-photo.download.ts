import type { IPhotoDownload } from '../../application/media/ports/photo-download.interface.js';

const TIMEOUT_MS = 8000;
const MAX_BYTES = 15 * 1024 * 1024;

export class HttpsPhotoDownload implements IPhotoDownload {
  async download(url: string): Promise<Uint8Array | null> {
    if (!url.startsWith('https://')) return null;
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const isPhoto = response.ok && response.headers.get('content-type')?.startsWith('image/') === true;
    if (!isPhoto || !response.body) {
      await response.body?.cancel();
      return null;
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_BYTES) return null;
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
