import { FaqList } from '@/components/faq/faq-list';
import type { IServiceQuestion } from '../utils/data';
import { ServiceHelp } from './service-help';

export interface IServiceQuestionsProps {
  readonly title: string;
  readonly items: readonly IServiceQuestion[];
}

/** The questions about one service, on its own page. */
export const ServiceQuestions = ({ title, items }: IServiceQuestionsProps) => (
  <section aria-labelledby="service-questions-title" className="mu-wrap sv-questions">
    <div className="sv-questions-side">
      <h2 id="service-questions-title">{title}</h2>
      <ServiceHelp />
    </div>
    <FaqList items={items} />
  </section>
);
