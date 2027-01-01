import { FaqAnswer } from './faq-answer';
import '@/styles/components/faq.css';

interface IFaqEntry {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export interface IFaqListProps {
  readonly items: readonly IFaqEntry[];
  readonly isFirstOpen?: boolean;
  readonly idPrefix?: string;
}

/** Every answer is in the HTML, for search engines, and opens without JavaScript. */
export const FaqList = ({ items, isFirstOpen = true, idPrefix = 'hoi-dap' }: IFaqListProps) => (
  <div className="faq-list">
    {items.map(({ id, question, answer }, index) => (
      <details key={id} id={`${idPrefix}-${id}`} className="faq-item" open={isFirstOpen && index === 0}>
        <summary>
          <h3>{question}</h3>
          <span className="faq-icon" aria-hidden="true" />
        </summary>
        <FaqAnswer text={answer} />
      </details>
    ))}
  </div>
);
