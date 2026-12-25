'use client';

import { useTranslations } from 'next-intl';
import type { InputHTMLAttributes, ReactNode, SyntheticEvent, TextareaHTMLAttributes } from 'react';
import { useSending } from '@/features/account/hooks/use-sending';

/** What the conversation says once it happened, or why it did not; `undefined` when another window goes on. */
type ActionResult = { readonly text: string } | { readonly problem: string } | undefined;

export interface IActionFormProps {
  readonly label: string;
  readonly run: () => Promise<ActionResult> | ActionResult;
  readonly onDone: (text: string) => void;
  readonly children?: ReactNode;
}

/** A proposal that one press confirms, with what can still be changed of it. */
export const ActionForm = ({ label, run, onDone, children }: IActionFormProps) => {
  const t = useTranslations('assistantActions');
  const { isSending, problem, setProblem, send } = useSending();
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void send(async () => {
      const result = await run();
      if (result === undefined) return;
      if ('text' in result) onDone(result.text);
      else setProblem(result.problem);
    });
  };
  return (
    <form className="agent-action" onSubmit={submit}>
      <div className="agent-action-heading">
        <span>{t('eyebrow')}</span>
        <strong>{label}</strong>
      </div>
      {children}
      {problem === undefined ? null : (
        <p className="agent-error" role="alert">
          {problem}
        </p>
      )}
      <button type="submit" className="agent-primary" disabled={isSending}>
        {isSending ? t('working') : label}
      </button>
    </form>
  );
};

interface IFieldFrameProps {
  readonly label: string;
  readonly children: ReactNode;
}

export const ActionField = ({ label, children }: IFieldFrameProps) => (
  <label className="agent-field">
    <span>{label}</span>
    {children}
  </label>
);

interface IOnText {
  readonly label: string;
  readonly onText: (value: string) => void;
}

export const ActionInput = ({ label, onText, ...input }: IOnText & InputHTMLAttributes<HTMLInputElement>) => (
  <ActionField label={label}>
    <input
      type="text"
      {...input}
      onChange={(event) => {
        onText(event.target.value);
      }}
    />
  </ActionField>
);

export const ActionText = ({ label, onText, ...input }: IOnText & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <ActionField label={label}>
    <textarea
      rows={3}
      {...input}
      onChange={(event) => {
        onText(event.target.value);
      }}
    />
  </ActionField>
);
