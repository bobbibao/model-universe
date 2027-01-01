import sharp from 'sharp';
import { renderSVG } from 'uqr';

/** What the shop answers when a QR code can be paid now, whatever it is for: `qrCode` is the text of the code. */
interface IPayable {
  readonly qrCode: string;
}

const isPayable = (value: unknown): value is IPayable =>
  typeof value === 'object' && value !== null && typeof (value as Partial<IPayable>).qrCode === 'string';

/** The answer itself, or one of its fields: a checkout has its payment beside the prices. */
const payableIn = (answer: unknown): IPayable | undefined => {
  if (isPayable(answer)) return answer;
  return typeof answer === 'object' && answer !== null ? Object.values(answer).find(isPayable) : undefined;
};

/** The QR code of an answer as a PNG, large enough for the camera of a phone; `null` when nothing can be paid with it. */
export const paymentPictureOf = async (answer: unknown): Promise<string | null> => {
  const payable = payableIn(answer);
  if (!payable) return null;
  const drawing = renderSVG(payable.qrCode, { ecc: 'M', border: 4, pixelSize: 10 });
  const picture = await sharp(Buffer.from(drawing)).png({ palette: true }).toBuffer();
  return picture.toString('base64');
};
