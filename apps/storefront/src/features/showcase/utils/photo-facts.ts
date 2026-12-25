import sharp from 'sharp';

/** The photo is judged by the outer bands of its smallest copy. */
const SIZE = 24;
const BAND = 2;
const LIGHT_LUMA = 200;
const TIMEOUT_MS = 2500;

export interface IPhotoFacts {
  readonly width: number;
  readonly height: number;
  /** A white backdrop or white margins, which show as a pale box on the page. */
  readonly isLight: boolean;
}

/** The mean brightness of the top, bottom, left and right band. */
const bandsOf = (pixels: Buffer, channels: number): readonly number[] => {
  const luma = (x: number, y: number): number => {
    const at = (y * SIZE + x) * channels;
    const [red = 0, green = 0, blue = 0] = pixels.subarray(at, at + 3);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const far = SIZE - 1;
  const cells = Array.from({ length: SIZE * BAND }, (_, index) => ({
    along: index % SIZE,
    in: Math.floor(index / SIZE),
  }));
  const mean = (at: (cell: (typeof cells)[number]) => number): number =>
    cells.reduce((sum, cell) => sum + at(cell), 0) / cells.length;
  return [
    mean((cell) => luma(cell.along, cell.in)),
    mean((cell) => luma(cell.along, far - cell.in)),
    mean((cell) => luma(cell.in, cell.along)),
    mean((cell) => luma(far - cell.in, cell.along)),
  ];
};

export const factsOf = async (photo: Buffer): Promise<IPhotoFacts> => {
  const { width, height, orientation = 1 } = await sharp(photo).metadata();
  const { data, info } = await sharp(photo)
    .resize(SIZE, SIZE, { fit: 'fill' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  // From 5 on the camera was turned by a quarter.
  const [shownWidth, shownHeight] = orientation >= 5 ? [height, width] : [width, height];
  return { width: shownWidth, height: shownHeight, isLight: Math.max(...bandsOf(data, info.channels)) > LIGHT_LUMA };
};

/** An uploaded photo never changes under its address, so each is read once. */
const known = new Map<string, IPhotoFacts>();

/** A photo that cannot be read counts as a dark one of no size. */
export const readPhotoFacts = async (src: string): Promise<IPhotoFacts> => {
  const before = known.get(src);
  if (before) return before;
  try {
    const answer = await fetch(src, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!answer.ok) throw new Error(`The photo answered ${String(answer.status)}.`);
    const facts = await factsOf(Buffer.from(await answer.arrayBuffer()));
    known.set(src, facts);
    return facts;
  } catch {
    return { width: 0, height: 0, isLight: false };
  }
};
