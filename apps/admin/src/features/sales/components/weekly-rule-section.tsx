import { MAX_SALE_PERCENT } from '@mu/domain';
import { Button, FormPageSection, Switch, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import {
  completeValues,
  type IWholeFieldSpec,
  WholeFields,
  type WholeValues,
} from '../../../components/forms/whole-fields';
import { useWrite } from '../../../hooks/use-write';
import { saveWeeklyRule, type WeeklyRule } from '../utils/sale';

const FIELDS = [
  { key: 'minAgeDays', label: 'Trong kho ít nhất (ngày)', min: 30, max: 730 },
  { key: 'productLimit', label: 'Số sản phẩm mỗi tuần', min: 1, max: 100 },
  { key: 'maxPercent', label: 'Giảm tối đa (%)', min: 11, max: MAX_SALE_PERCENT },
] as const satisfies readonly IWholeFieldSpec<string>[];
type RuleKey = (typeof FIELDS)[number]['key'];

interface IWeeklyRuleSectionProps {
  readonly rule: WeeklyRule;
  readonly onSaved: () => Promise<void>;
}

/** Lets the server put slow sellers on sale each Monday. */
export const WeeklyRuleSection = ({ rule, onSaved }: IWeeklyRuleSectionProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [isEnabled, setIsEnabled] = useState(rule.enabled);
  const [values, setValues] = useState<WholeValues<RuleKey>>(rule);
  const [isChecked, setIsChecked] = useState(false);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const limits = completeValues(FIELDS, values);
    if (!limits) return;
    const { minAgeDays, productLimit, maxPercent } = limits;
    await write(async () => {
      await saveWeeklyRule({ enabled: isEnabled, minAgeDays, productLimit, maxPercent });
      await onSaved();
      notify({ tone: 'success', title: 'Đã lưu lịch sale hàng tuần.' });
    });
  };

  return (
    <FormPageSection
      title="Tự chọn hàng tồn lâu để sale mỗi tuần"
      description="Bắt đầu từ thứ Hai. Hàng nằm kho càng lâu được giảm càng sâu, miễn còn đủ lợi nhuận. Tuổi tồn tính từ lần nhập gần nhất."
      className="p-4 sm:p-5"
      actions={<Switch label="Bật sale hàng tuần" checked={isEnabled} onCheckedChange={setIsEnabled} />}
    >
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
          <WholeFields
            fields={FIELDS}
            values={values}
            isChecked={isChecked}
            onChange={(key, value) => {
              setValues((current) => ({ ...current, [key]: value }));
            }}
          />
          <Button type="submit" variant="secondary" isLoading={isBusy}>
            Lưu lịch hàng tuần
          </Button>
        </div>
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </FormPageSection>
  );
};
