import { Button, FormPageSection } from '@mu/ui';
import { type ReactNode, useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import { saveSetting, type SettingChange } from '../utils/agent-settings';

interface ISettingFormProps {
  readonly title: string;
  readonly saveLabel: string;
  readonly version: number;
  /** `null` while a field is empty. */
  readonly change: SettingChange | null;
  readonly onSaved: () => Promise<void>;
  readonly children: ReactNode;
}

/** One setting, saved with its own button. */
export const SettingForm = ({ title, saveLabel, version, change, onSaved, children }: ISettingFormProps) => {
  const { write, isBusy, problem } = useWrite();
  const [isIncomplete, setIsIncomplete] = useState(false);
  const id = useId();
  const save = async (): Promise<void> => {
    setIsIncomplete(change === null);
    if (!change) return;
    await write(async () => {
      await saveSetting(change, version);
      await onSaved();
    });
  };
  const shown =
    isIncomplete && change === null ? 'Hãy điền đầy đủ các ô bắt buộc bằng số hợp lệ rồi lưu lại.' : problem;
  return (
    <FormPageSection title={title}>
      <form
        id={id}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {children}
        {shown ? <Alert>{shown}</Alert> : null}
        <Button type="submit" className="self-start" isLoading={isBusy}>
          {saveLabel}
        </Button>
      </form>
    </FormPageSection>
  );
};
