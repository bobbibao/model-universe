'use client';

import { Button, Icon } from '@mu/ui';
import { useAssistant } from './assistant-provider.island';

/** Opens the assistant with a question in its field, to be changed or sent. */
export const AskAboutIsland = ({ label, question }: { readonly label: string; readonly question: string }) => {
  const { setQuestion, setIsPanelOpen } = useAssistant();
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={() => {
        setQuestion(question);
        setIsPanelOpen(true);
      }}
    >
      <Icon name="spark" size={16} />
      {label}
    </Button>
  );
};
