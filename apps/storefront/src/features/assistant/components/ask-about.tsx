'use client';

import { PromoIcon } from '@/components/icons/promo-icon';
import { useAssistant } from './assistant-provider';

/** Opens the assistant with a question in its field, to be changed or sent. */
export const AskAbout = ({ label, question }: { readonly label: string; readonly question: string }) => {
  const { setQuestion, setIsPanelOpen } = useAssistant();
  return (
    <button
      type="button"
      className="product-secondary-action"
      onClick={() => {
        setQuestion(question);
        setIsPanelOpen(true);
      }}
    >
      <PromoIcon name="star" size={16} />
      {label}
    </button>
  );
};

/** Puts a question into the field of the conversation beside it. */
export const SuggestQuestion = ({ label, question }: { readonly label: string; readonly question: string }) => {
  const { setQuestion } = useAssistant();
  return (
    <button
      type="button"
      className="agent-primary"
      onClick={() => {
        setQuestion(question);
      }}
    >
      {label}
    </button>
  );
};
