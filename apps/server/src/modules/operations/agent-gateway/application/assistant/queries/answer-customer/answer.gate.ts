import { sentenceEnd } from '../../../../domain/assistant/stated-numbers.js';
import type { ReplyPiece } from '../../ports/customer.planner.interface.js';

/**
 * Lets the words of an answer through while the model writes them, but a sentence with a number or an address only once
 * it is whole and right. After a wrong one nothing more is shown: the answer is written again.
 */
export class AnswerGate {
  private sentence = '';
  private shownLength = 0;
  private isClosed = false;

  constructor(
    private readonly show: (piece: ReplyPiece) => void,
    private readonly isRight: (sentence: string) => boolean,
  ) {}

  pass(piece: ReplyPiece): void {
    if (piece.type === 'restart') {
      this.sentence = '';
      this.shownLength = 0;
      this.isClosed = false;
    }
    if (piece.type === 'answer') this.write(piece.delta);
    else this.show(piece);
  }

  private write(delta: string): void {
    if (this.isClosed) return;
    this.sentence += delta;
    for (let end = sentenceEnd(this.sentence); end >= 0; end = sentenceEnd(this.sentence)) {
      if (!this.isRight(this.sentence.slice(0, end))) {
        this.isClosed = true;
        return;
      }
      this.showUntil(end);
      this.sentence = this.sentence.slice(end);
      this.shownLength = 0;
    }
    if (!/[\d/]/.test(this.sentence)) this.showUntil(this.sentence.length);
  }

  private showUntil(end: number): void {
    const delta = this.sentence.slice(this.shownLength, end);
    if (delta) this.show({ type: 'answer', delta });
    this.shownLength = Math.max(this.shownLength, end);
  }
}
