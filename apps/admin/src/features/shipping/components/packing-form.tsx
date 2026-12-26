import { Button, Checkbox, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { CARRIER_NAMES, carrierNameOf } from '../utils/carrier';
import { type Packing, savePacking } from '../utils/setup';
import {
  completeValues,
  type IWholeFieldSpec,
  WholeFields,
  type WholeValues,
} from '../../../components/forms/whole-fields';
import { BOX_FIELDS, type BoxKey } from '../utils/box-fields';

const RULE_FIELDS = [
  { key: 'maxWeightGram', label: 'Nặng tối đa (g)', min: 500, max: 100_000 },
  { key: 'maxSideCm', label: 'Cạnh dài nhất (cm)', min: 10, max: 300 },
  { key: 'maxSumCm', label: 'Dài + rộng + cao (cm)', min: 20, max: 600 },
  { key: 'volumetricDivisor', label: 'Hệ số quy đổi', min: 1000, max: 10_000 },
] as const satisfies readonly IWholeFieldSpec<string>[];
type RuleKey = (typeof RULE_FIELDS)[number]['key'];

const SETTING_FIELDS = [
  { key: 'paddingCm', label: 'Đệm thành thùng (cm)', min: 0, max: 10 },
  { key: 'wrapCm', label: 'Bọc mỗi hộp (cm)', min: 0, max: 5 },
  { key: 'maxStackLoadGram', label: 'Tải đè lên một hộp (g)', min: 0, max: 50_000 },
  { key: 'maxParcelsPerOrder', label: 'Số kiện tối đa mỗi đơn', min: 1, max: 10 },
  { key: 'handlingVndPerParcel', label: 'Chi phí đóng mỗi kiện (₫)', min: 0, max: 1_000_000 },
  { key: 'splitPenaltyVnd', label: 'Cộng cho mỗi kiện thêm (₫)', min: 0, max: 1_000_000 },
] as const satisfies readonly IWholeFieldSpec<string>[];
type SettingKey = (typeof SETTING_FIELDS)[number]['key'];

interface IRule {
  readonly key: string;
  readonly isVerified: boolean;
  readonly limits: WholeValues<RuleKey>;
}
const DEFAULT_KEY = 'default';
const ruleName = (key: string): string => (key === DEFAULT_KEY ? 'Các hãng khác' : carrierNameOf(key));

interface IPackingFormProps {
  readonly packing: Packing;
  readonly onSaved: () => Promise<void>;
}

/** What each carrier takes, and how the shop packs. */
export const PackingForm = ({ packing, onSaved }: IPackingFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [rules, setRules] = useState<readonly IRule[]>(() =>
    packing.carriers.map(({ key, verified, ...limits }) => ({ key, isVerified: verified, limits })),
  );
  const [settings, setSettings] = useState<WholeValues<SettingKey>>(packing.settings);
  const [box, setBox] = useState<WholeValues<BoxKey>>(packing.fallback);
  const [isChecked, setIsChecked] = useState(false);
  const base = rules.find(({ key }) => key === DEFAULT_KEY);
  const others = Object.keys(CARRIER_NAMES).filter((id) => !rules.some(({ key }) => key === id));

  const change = (key: string, values: Partial<IRule>): void => {
    setRules((current) => current.map((rule) => (rule.key === key ? { ...rule, ...values } : rule)));
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const carriers = rules.flatMap(({ key, isVerified, limits }) => {
      const complete = completeValues(RULE_FIELDS, limits);
      return complete ? [{ ...complete, key, verified: isVerified }] : [];
    });
    const chosen = completeValues(SETTING_FIELDS, settings);
    const fallback = completeValues(BOX_FIELDS, box);
    if (carriers.length < rules.length || !chosen || !fallback) return;
    const { paddingCm, wrapCm, maxStackLoadGram, maxParcelsPerOrder, handlingVndPerParcel, splitPenaltyVnd } = chosen;
    const { weightGram, lengthCm, widthCm, heightCm } = fallback;
    await write(async () => {
      await savePacking({
        carriers,
        settings: {
          ...{ paddingCm, wrapCm, maxStackLoadGram, maxParcelsPerOrder },
          ...{ handlingVndPerParcel, splitPenaltyVnd },
        },
        fallback: { weightGram, lengthCm, widthCm, heightCm, orientation: packing.fallback.orientation },
      });
      await onSaved();
      notify({ tone: 'success', title: 'Đã lưu cách đóng gói.' });
    });
  };

  return (
    <FormPageSection
      title="Đóng gói và giới hạn của hãng"
      description="Hệ thống chọn thùng và cách chia kiện rẻ nhất trong các giới hạn này. Hãng tính phí theo số lớn hơn giữa cân thật và dài × rộng × cao ÷ hệ số."
      className="p-4 sm:p-5"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="space-y-2.5">
          {rules.map(({ key, isVerified, limits }) => (
            <fieldset
              key={key}
              className="rounded-control border border-ivory-line px-3.5 py-2.5 dark:border-strokedark"
            >
              <legend className="px-1 text-xs font-semibold">{ruleName(key)}</legend>
              <div className="grid grid-cols-2 items-end gap-3 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
                <WholeFields
                  fields={RULE_FIELDS}
                  values={limits}
                  isChecked={isChecked}
                  onChange={(field, value) => {
                    change(key, { limits: { ...limits, [field]: value } });
                  }}
                />
                <div className="col-span-2 pb-2 xl:col-span-1">
                  <Checkbox
                    label="Đã đối chiếu hợp đồng"
                    checked={isVerified}
                    onCheckedChange={(checked) => {
                      change(key, { isVerified: checked === true });
                    }}
                  />
                </div>
              </div>
            </fieldset>
          ))}
        </div>
        {base && others.length > 0 ? (
          <SelectField
            label="Thêm giới hạn riêng cho hãng"
            className="max-w-xs"
            placeholder="Chọn hãng"
            options={others.map((id) => ({ value: id, label: carrierNameOf(id) }))}
            value=""
            onValueChange={(id) => {
              if (id) setRules([...rules, { key: id, isVerified: false, limits: base.limits }]);
            }}
          />
        ) : null}
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-semibold">Cách đóng gói</legend>
          <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
            <WholeFields
              fields={SETTING_FIELDS}
              values={settings}
              isChecked={isChecked}
              onChange={(key, value) => {
                setSettings((current) => ({ ...current, [key]: value }));
              }}
            />
          </div>
        </fieldset>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-semibold">Hộp điển hình khi sản phẩm chưa có kích thước</legend>
          <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-4">
            <WholeFields
              fields={BOX_FIELDS}
              values={box}
              isChecked={isChecked}
              onChange={(key, value) => {
                setBox((current) => ({ ...current, [key]: value }));
              }}
            />
          </div>
        </fieldset>
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Lưu cách đóng gói
        </Button>
      </form>
    </FormPageSection>
  );
};
