import { Button, Modal } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { problemMessage } from '../../../lib/api/api-problem';
import { type CopyTexts, MAX_READ_PRODUCTS, suggestCopy } from '../utils/copy-suggestion';
import { type Channel, type IDraftForm, LIMITS, type MarketedProduct } from '../utils/draft';

const TONES = ['Tự nhiên, rõ ràng', 'Hào hứng', 'Sang trọng', 'Thân thiện', 'Hài hước'].map((tone) => ({
  value: tone,
  label: tone,
}));

/** The boxes each channel has. */
const FIELDS: Readonly<Record<Channel, readonly (keyof CopyTexts)[]>> = {
  facebook: ['message'],
  meta: ['headline', 'primaryText'],
  google: ['headlines', 'descriptions', 'keywords'],
  tiktok: ['adText'],
};

interface ICopySuggestionModalProps {
  readonly form: IDraftForm;
  readonly products: readonly MarketedProduct[];
  readonly onChange: (next: Partial<IDraftForm>) => void;
  readonly onClose: () => void;
}

/** Asks the agent for a text; it lands in the draft only when somebody takes it. */
export const CopySuggestionModal = ({ form, products, onChange, onClose }: ICopySuggestionModalProps) => {
  const [copy, setCopy] = useState<CopyTexts>();
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const fields = FIELDS[form.channel];
  const written = copy ? fields.map((field) => copy[field]).filter(Boolean) : [];

  const ask = async (): Promise<void> => {
    setIsBusy(true);
    setProblem(undefined);
    setCopy(undefined);
    try {
      setCopy(await suggestCopy(form, products));
    } catch (error) {
      setProblem(problemMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onOpenChange={onClose}
      title="Nhờ Agent gợi ý nội dung"
      footer={
        <>
          <Button variant="secondary" isLoading={isBusy} disabled={!form.brief.trim()} onClick={() => void ask()}>
            {copy ? 'Gợi ý lại' : 'Gợi ý'}
          </Button>
          {copy && written.length > 0 ? (
            <Button
              onClick={() => {
                onChange(Object.fromEntries(fields.map((field) => [field, copy[field]])));
                onClose();
              }}
            >
              Dùng nội dung này
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextAreaField
          label="Yêu cầu"
          isRequired
          rows={3}
          maxLength={LIMITS.brief}
          placeholder="Ví dụ: giới thiệu mẫu mới, nhấn mạnh khung hợp kim"
          hint={
            products.length > MAX_READ_PRODUCTS ? `Agent chỉ đọc ${MAX_READ_PRODUCTS} sản phẩm đầu tiên.` : undefined
          }
          value={form.brief}
          onValueChange={(brief) => {
            onChange({ brief });
          }}
        />
        <TextField
          label="Khách hàng hướng tới"
          maxLength={LIMITS.audience}
          value={form.audience}
          onValueChange={(audience) => {
            onChange({ audience });
          }}
        />
        <SelectField
          label="Giọng văn"
          value={form.tone}
          options={TONES}
          onValueChange={(tone) => {
            onChange({ tone });
          }}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        {copy ? (
          <section aria-label="Gợi ý của Agent" className="text-sm">
            <p className="max-h-72 overflow-y-auto rounded-control bg-fill p-4 whitespace-pre-wrap dark:bg-boxdark-2">
              {written.join('\n\n') || 'Agent chưa trả nội dung cho kênh này.'}
            </p>
          </section>
        ) : null}
      </div>
    </Modal>
  );
};
