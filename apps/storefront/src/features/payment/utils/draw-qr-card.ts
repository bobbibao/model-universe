import { V_MARK, VIETQR, WORDMARK } from './vietqr';

export interface IQrCard {
  /** The code itself, already drawn. */
  readonly code: HTMLCanvasElement;
  readonly shopLogo: HTMLImageElement | undefined;
  readonly bankLogo: HTMLImageElement | undefined;
  readonly lead: string;
  readonly amountLabel: string;
  readonly amount: string;
  /** The transfer by hand, line by line. */
  readonly rows: readonly { readonly label: string; readonly value: string; readonly isStrong: boolean }[];
  readonly expiry: string;
}

const WIDTH = 1080;
const CENTER = WIDTH / 2;
const CARD = { left: 72, top: 360, width: 936, radius: 32 } as const;
const INSET = 56;
const INNER_LEFT = CARD.left + INSET;
const INNER_RIGHT = CARD.left + CARD.width - INSET;
const INNER_WIDTH = INNER_RIGHT - INNER_LEFT;
const WORDMARK_HEIGHT = 96;
const FRAME = 640;
const ROW_HEIGHT = 84;
const PILL_HEIGHT = 64;
const NAPAS_WIDTH = 232;
const MARK_HEIGHT = 56;
const LABEL_WIDTH = 300;
const SCHEME_FONT = 'Arial, Helvetica, sans-serif';
const COLOR = {
  ...{ ground: '#eef2f7', band: '#102a43', card: '#ffffff', line: '#e4e9f0', rowLine: '#eef1f5' },
  ...{ muted: '#606a7f', ink: '#111827', pill: '#fdf3dc', pillText: '#7a5c1e' },
} as const;

type Box = readonly [x: number, y: number, width: number, height: number];

interface IText {
  readonly size: number;
  readonly color: string;
  readonly weight?: number;
  readonly align?: CanvasTextAlign;
  readonly max?: number;
}

type Shapes = readonly { readonly path: string; readonly color: string }[];

const pen = (context: CanvasRenderingContext2D, family: string) => ({
  fill: (color: string, box: Box): void => {
    context.fillStyle = color;
    context.fillRect(...box);
  },
  round: (color: string, box: Box, radius: number): void => {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(...box, radius);
    context.fill();
  },
  text: (value: string, x: number, y: number, style: IText): void => {
    const { size, color, weight = 400, align = 'center', max = INNER_WIDTH } = style;
    context.font = `${String(weight)} ${String(size)}px ${family}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y, max);
  },
  widthOf: (value: string, size: number, weight: number): number => {
    context.font = `${String(weight)} ${String(size)}px ${family}`;
    return context.measureText(value).width;
  },
  /** Draws in the units of the mark. */
  scaled: (x: number, y: number, scale: number, draw: () => void): void => {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    draw();
    context.restore();
  },
  shapes: (shapes: Shapes): void => {
    for (const { path, color } of shapes) {
      context.fillStyle = color;
      context.fill(new Path2D(path));
    }
  },
  /** Two words of a mark in their own colours, one after the other. */
  words: (font: string, y: number, words: readonly (readonly [string, string])[], start: number, gap: number): void => {
    context.font = font;
    context.textAlign = 'left';
    let x = start;
    for (const [word, color] of words) {
      context.fillStyle = color;
      context.fillText(word, x, y);
      x += context.measureText(word).width + gap;
    }
  },
});
type Pen = ReturnType<typeof pen>;

const drawHead = ({ fill, text }: Pen, context: CanvasRenderingContext2D, logo: HTMLImageElement | undefined): void => {
  fill(COLOR.band, [0, 0, WIDTH, CARD.top + PILL_HEIGHT]);
  if (!logo) {
    text('Model Universe', CENTER, 200, { size: 56, color: COLOR.card, weight: 600 });
    return;
  }
  const height = 248;
  const width = (logo.naturalWidth / logo.naturalHeight) * height;
  context.drawImage(logo, (WIDTH - width) / 2, 48, width, height);
};

const drawCard = ({ round }: Pen, context: CanvasRenderingContext2D, height: number): void => {
  context.save();
  context.shadowColor = 'rgba(16, 42, 67, 0.14)';
  context.shadowBlur = 48;
  context.shadowOffsetY = 16;
  round(COLOR.card, [CARD.left, CARD.top, CARD.width, height], CARD.radius);
  context.restore();
};

const drawWordmark = ({ scaled, shapes, words }: Pen, top: number): void => {
  const scale = WORDMARK_HEIGHT / WORDMARK.height;
  scaled((WIDTH - WORDMARK.width * scale) / 2, top, scale, () => {
    shapes(WORDMARK.shapes);
    words(
      `800 40px ${SCHEME_FONT}`,
      47,
      [
        ['IET', VIETQR.red],
        ['QR', VIETQR.navy],
      ],
      62,
      -1,
    );
  });
};

const drawCode = (
  { scaled, round, shapes }: Pen,
  context: CanvasRenderingContext2D,
  code: HTMLCanvasElement,
  top: number,
) => {
  const left = (WIDTH - FRAME) / 2;
  const padding = 32;
  const size = FRAME - padding * 2;
  context.strokeStyle = VIETQR.navy;
  context.lineWidth = 4;
  context.strokeRect(left, top, FRAME, FRAME);
  context.imageSmoothingEnabled = false;
  context.drawImage(code, left + padding, top + padding, size, size);
  context.imageSmoothingEnabled = true;
  // As large as on the page: 44 of 232.
  const mark = Math.round(size * (44 / 232));
  scaled((WIDTH - mark) / 2, top + (FRAME - mark) / 2, mark / V_MARK.size, () => {
    round(COLOR.card, [0, 0, V_MARK.size, V_MARK.size], V_MARK.radius);
    shapes(V_MARK.shapes);
  });
};

const drawBanks = (
  { fill, scaled, words }: Pen,
  context: CanvasRenderingContext2D,
  logo: HTMLImageElement | undefined,
  top: number,
): void => {
  const gap = 40;
  const line = 3;
  const logoWidth = logo ? (logo.naturalWidth / logo.naturalHeight) * MARK_HEIGHT : 0;
  const left = (WIDTH - NAPAS_WIDTH - (logo ? gap * 2 + line + logoWidth : 0)) / 2;
  scaled(left, top, MARK_HEIGHT / 28, () => {
    words(
      `italic 800 21px ${SCHEME_FONT}`,
      21,
      [
        ['napas', VIETQR.navy],
        ['247', VIETQR.green],
      ],
      0,
      4,
    );
  });
  if (!logo) return;
  const lineLeft = left + NAPAS_WIDTH + gap;
  fill(VIETQR.navy, [lineLeft, top - 4, line, 64]);
  context.drawImage(logo, lineLeft + line + gap, top, logoWidth, MARK_HEIGHT);
};

const drawRows = ({ fill, text }: Pen, rows: IQrCard['rows'], top: number): void => {
  for (const [index, { label, value, isStrong }] of rows.entries()) {
    const y = top + index * ROW_HEIGHT;
    fill(COLOR.rowLine, [INNER_LEFT, y, INNER_WIDTH, 2]);
    text(label, INNER_LEFT, y + 54, { size: 28, color: COLOR.muted, align: 'left', max: LABEL_WIDTH });
    text(value, INNER_RIGHT, y + 54, {
      ...{ size: 32, color: COLOR.ink, align: 'right', max: CARD.width - 420 },
      weight: isStrong ? 600 : 500,
    });
  }
};

/**
 * The payment as a picture to keep: bank apps read a code from the photos, which is how people pay on the phone that
 * shows it. The same card as on the page under the logo of the shop, then the transfer in words. `null` where the
 * browser cannot draw.
 */
export const drawQrCard = (card: IQrCard): HTMLCanvasElement | null => {
  const wordmarkTop = CARD.top + 64;
  const frameTop = wordmarkTop + WORDMARK_HEIGHT + 28;
  const banksTop = frameTop + FRAME + 36;
  const leadTop = banksTop + MARK_HEIGHT + 64;
  const amountTop = leadTop + 56;
  const rowsTop = amountTop + 170;
  const pillTop = rowsTop + card.rows.length * ROW_HEIGHT + 40;
  const cardBottom = pillTop + PILL_HEIGHT + 56;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = cardBottom + 72;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const draw = pen(context, getComputedStyle(document.body).fontFamily);

  draw.fill(COLOR.ground, [0, 0, WIDTH, canvas.height]);
  drawHead(draw, context, card.shopLogo);
  drawCard(draw, context, cardBottom - CARD.top);
  drawWordmark(draw, wordmarkTop);
  drawCode(draw, context, card.code, frameTop);
  drawBanks(draw, context, card.bankLogo, banksTop);
  draw.text(card.lead, CENTER, leadTop, { size: 28, color: COLOR.muted });
  draw.fill(COLOR.line, [INNER_LEFT, amountTop - 8, INNER_WIDTH, 2]);
  draw.text(card.amountLabel, CENTER, amountTop + 56, { size: 28, color: COLOR.muted });
  draw.text(card.amount, CENTER, amountTop + 132, { size: 72, color: COLOR.band, weight: 600 });
  drawRows(draw, card.rows, rowsTop);
  const pillWidth = draw.widthOf(card.expiry, 28, 500) + 64;
  draw.round(COLOR.pill, [(WIDTH - pillWidth) / 2, pillTop, pillWidth, PILL_HEIGHT], PILL_HEIGHT / 2);
  draw.text(card.expiry, CENTER, pillTop + 42, { size: 28, color: COLOR.pillText, weight: 500 });
  return canvas;
};
