import { Query } from '@nestjs/cqrs';
import type { IProductCard } from '../../../../../../catalog/products/index.js';
import type { AssistantLocale } from '../../assistant-texts.js';
import type { CheckedAction } from '../../../actions/services/action.checker.js';

export interface ICustomerQuestion {
  readonly message: string;
  readonly locale: AssistantLocale;
  /** The oldest first. */
  readonly history: readonly { readonly role: 'user' | 'assistant'; readonly text: string }[];
  /** The page the customer looks at. */
  readonly path: string;
  readonly cart: readonly { readonly productId: number; readonly quantity: number }[];
}

export interface IAssistantReply {
  readonly answer: string;
  readonly products: readonly IProductCard[];
  /** Pages of the shop the answer rests on. */
  readonly sources: readonly { readonly label: string; readonly path: string }[];
  readonly actions: readonly CheckedAction[];
}

/** What the customer sees while the reply is prepared; the reply replaces all of it. */
export type AssistantProgress =
  | { readonly type: 'progress'; readonly step: 'thinking' | 'analyzing' | 'writing' | 'cached' }
  | { readonly type: 'progress'; readonly step: 'read'; readonly kind: string }
  | { readonly type: 'products'; readonly products: readonly IProductCard[] }
  | { readonly type: 'answer'; readonly delta: string }
  | { readonly type: 'restart' };

/** A question to the shopping assistant. It changes nothing: what it proposes waits for the customer. */
export class AnswerCustomerQuery extends Query<IAssistantReply> {
  constructor(
    readonly question: ICustomerQuestion,
    /** `null` for a guest. */
    readonly customerUserId: number | null,
    /** Tells people apart; the same for the same person. */
    readonly visitorKey: string,
    readonly signal: AbortSignal,
    readonly onProgress: (progress: AssistantProgress) => void,
  ) {
    super();
  }
}
