import { Button, FormPageSection } from '@mu/ui';
import type { ReactNode } from 'react';
import { TextAreaField, TextField } from '../../../components/forms/fields';
import { type DraftErrors, type IDraftForm, LIMITS } from '../utils/draft';

interface IDraftTextsProps {
  readonly form: IDraftForm;
  readonly errors: DraftErrors;
  readonly onChange: (next: Partial<IDraftForm>) => void;
  readonly onSuggest: () => void;
}

const counterOf = (text: string, max: number): string => `${text.length}/${max} ký tự`;

const boxesOf = ({ form, errors, onChange }: Omit<IDraftTextsProps, 'onSuggest'>): ReactNode => {
  const area = (
    field: 'message' | 'primaryText' | 'adText' | 'headlines' | 'descriptions' | 'keywords',
    label: string,
    hint: string,
    rows: number,
  ) => (
    <TextAreaField
      label={label}
      hint={hint}
      rows={rows}
      value={form[field]}
      error={errors[field]}
      {...(field === 'message' || field === 'primaryText' || field === 'adText' ? { maxLength: LIMITS[field] } : {})}
      onValueChange={(text) => {
        onChange({ [field]: text });
      }}
    />
  );
  switch (form.channel) {
    case 'facebook':
      return area('message', 'Nội dung bài đăng', counterOf(form.message, LIMITS.message), 8);
    case 'meta':
      return (
        <>
          <TextField
            label="Tiêu đề quảng cáo"
            hint={counterOf(form.headline, LIMITS.headline)}
            maxLength={LIMITS.headline}
            value={form.headline}
            onValueChange={(headline) => {
              onChange({ headline });
            }}
          />
          {area('primaryText', 'Nội dung quảng cáo', counterOf(form.primaryText, LIMITS.primaryText), 6)}
        </>
      );
    case 'google':
      return (
        <>
          {area('headlines', 'Tiêu đề', '3 đến 15 dòng, mỗi dòng tối đa 30 ký tự.', 5)}
          {area('descriptions', 'Mô tả', '2 đến 4 dòng, mỗi dòng tối đa 90 ký tự.', 4)}
          {area('keywords', 'Từ khóa', 'Mỗi dòng một từ khóa.', 4)}
        </>
      );
    case 'tiktok':
      return area('adText', 'Nội dung quảng cáo', counterOf(form.adText, LIMITS.adText), 3);
  }
};

export const DraftTexts = ({ onSuggest, ...boxes }: IDraftTextsProps) => (
  <FormPageSection
    title="Nội dung"
    actions={
      <Button variant="secondary" size="sm" onClick={onSuggest}>
        Nhờ Agent gợi ý
      </Button>
    }
  >
    <div className="flex flex-col gap-5">{boxesOf(boxes)}</div>
  </FormPageSection>
);
