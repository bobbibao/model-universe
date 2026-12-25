import { Button, FormPageSection } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextField } from '../../../components/forms/fields';
import { ApiProblem } from '../../../lib/api/api-problem';
import { useWrite } from '../../../hooks/use-write';
import { type AutonomyMode, type AutonomyModes, type Capability, saveSetting } from '../utils/agent-settings';

const CAPABILITIES: readonly { readonly name: Capability; readonly label: string }[] = [
  { name: 'promotion', label: 'Khuyến mãi (giảm giá, mã giảm giá)' },
  { name: 'facebook_post', label: 'Bài đăng Facebook' },
  { name: 'ads_meta', label: 'Quảng cáo Meta (Facebook, Instagram)' },
  { name: 'ads_google', label: 'Quảng cáo Google' },
  { name: 'ads_tiktok', label: 'Quảng cáo TikTok' },
  { name: 'inventory', label: 'Tồn kho và kênh bán' },
  { name: 'ops_tasks', label: 'Công việc và quy trình' },
];

const MODES: readonly { readonly value: AutonomyMode; readonly label: string }[] = [
  { value: 'off', label: 'Tắt' },
  { value: 'shadow', label: 'Quan sát, chỉ ghi nhận' },
  { value: 'ask', label: 'Hỏi người duyệt' },
  { value: 'auto_low', label: 'Tự làm việc rủi ro thấp' },
];

interface IAutonomyFormProps {
  readonly modes: AutonomyModes;
  readonly version: number;
  readonly onSaved: () => Promise<void>;
}

/** How freely the agent may act. The server decides whether a capability has earned more freedom. */
export const AutonomyForm = ({ modes, version, onSaved }: IAutonomyFormProps) => {
  const [draft, setDraft] = useState(modes);
  const [reason, setReason] = useState('');
  /** What the server says has not earned it. */
  const [unearned, setUnearned] = useState<readonly string[]>([]);
  const { write, isBusy, problem } = useWrite();
  const isChanged = CAPABILITIES.some(({ name }) => draft[name] !== modes[name]);
  const hasReason = reason.trim() !== '';

  const save = async (isForced: boolean): Promise<void> => {
    setUnearned([]);
    await write(async () => {
      try {
        await saveSetting({ key: 'autonomy', value: draft }, version, { reason, isForced });
      } catch (error) {
        if (error instanceof ApiProblem && error.reason === 'NOT_EARNED_YET') setUnearned([...new Set(error.paths)]);
        throw error;
      }
      await onSaved();
    });
  };

  return (
    <FormPageSection title="Mức tự chủ" description="Tạm dừng và giảm chi luôn được phép, ở mọi mức.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        {CAPABILITIES.map(({ name, label }) => (
          <SelectField
            key={name}
            label={label}
            value={draft[name]}
            options={MODES}
            onValueChange={(mode) => {
              if (mode) setDraft({ ...draft, [name]: mode });
            }}
          />
        ))}
        <TextField
          label="Lý do thay đổi"
          hint="Được ghi vào lịch sử."
          maxLength={500}
          value={reason}
          onValueChange={setReason}
        />
        {problem ? (
          <Alert>
            {problem}
            {unearned.length > 0 ? (
              <>
                <ul className="mt-2 list-disc pl-5">
                  {unearned.map((name) => (
                    <li key={name}>{CAPABILITIES.find((capability) => capability.name === name)?.label ?? name}</li>
                  ))}
                </ul>
                <p className="mt-2">
                  Cần đủ kết quả đo tốt trong 90 ngày và không có sự cố trong 30 ngày qua. Bạn vẫn có thể cho phép nếu
                  ghi lý do.
                </p>
              </>
            ) : null}
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" isLoading={isBusy} disabled={!isChanged}>
            Lưu mức tự chủ
          </Button>
          {unearned.length > 0 ? (
            <Button
              variant="secondary"
              className="text-danger"
              disabled={!hasReason || isBusy}
              onClick={() => void save(true)}
            >
              Vẫn cho phép, tôi chịu rủi ro
            </Button>
          ) : null}
        </div>
      </form>
    </FormPageSection>
  );
};
