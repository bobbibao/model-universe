const fileOf = (url: string, name: string): File => {
  const text = atob(url.split(',')[1] ?? '');
  return new File([Uint8Array.from(text, (letter) => letter.charCodeAt(0))], name, { type: 'image/png' });
};

/**
 * Keeps a picture: on a phone the sheet to share offers the photos, elsewhere it is downloaded, which `onDownloaded`
 * follows. Runs within the tap: iOS opens the sheet for nothing else.
 */
export const savePicture = (picture: HTMLCanvasElement, name: string, onDownloaded: () => void): void => {
  const url = picture.toDataURL('image/png');
  const download = (): void => {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    onDownloaded();
  };
  const share = { files: [fileOf(url, name)] };
  const isPhone = globalThis.matchMedia('(pointer: coarse)').matches;
  if (!isPhone || !('canShare' in navigator) || !navigator.canShare(share)) {
    download();
    return;
  }
  navigator.share(share).catch((error: unknown) => {
    if (!(error instanceof Error && error.name === 'AbortError')) download();
  });
};
