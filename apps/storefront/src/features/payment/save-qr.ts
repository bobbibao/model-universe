const PICTURE_SIZE = 720;
const MARGIN = 60;

const loadPicture = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const picture = new Image();
    picture.onload = () => {
      resolve(picture);
    };
    picture.onerror = () => {
      reject(new Error('The QR code could not be drawn.'));
    };
    picture.src = url;
  });

/** Saves the code as a PNG: on the phone that shows it, a bank app reads it from the pictures. */
export const saveQr = async (code: SVGSVGElement, fileName: string): Promise<void> => {
  const text = new XMLSerializer().serializeToString(code);
  const picture = await loadPicture(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`);
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE_SIZE;
  canvas.height = PICTURE_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, PICTURE_SIZE, PICTURE_SIZE);
  context.imageSmoothingEnabled = false;
  context.drawImage(picture, MARGIN, MARGIN, PICTURE_SIZE - 2 * MARGIN, PICTURE_SIZE - 2 * MARGIN);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = fileName;
  link.click();
};
