import { DEFAULT_RECOMMENDATION_SETTINGS } from '@mu/domain';
import { Button, Checkbox, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { completeValues, WholeFields } from '../../../components/forms/whole-fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { RecommendationSettings } from '../utils/recommendation';

const SWITCHES = [
  { key: 'isEnabled', label: 'Bật gợi ý sản phẩm trên toàn cửa hàng' },
  { key: 'preferInStockPreowned', label: 'Ưu tiên sản phẩm có bản đã qua sử dụng sẵn kho' },
  { key: 'enableFreeshipGapAddons', label: 'Gợi ý mua kèm để đạt ưu đãi vận chuyển' },
] as const;
const LIMITS = [
  { key: 'defaultLimit', label: 'Số sản phẩm hiển thị', min: 1, max: 12 },
  { key: 'maxPerBrandScale', label: 'Số mẫu tối đa cùng hãng và tỉ lệ', min: 1, max: 8 },
] as const;
const WEIGHTS = [
  { key: 'relevance', label: 'Độ tương đồng', min: 0, max: 100 },
  { key: 'preference', label: 'Sở thích của khách', min: 0, max: 100 },
  { key: 'cooccurrence', label: 'Hay được mua hoặc xem cùng', min: 0, max: 100 },
  { key: 'popularity', label: 'Mức độ quan tâm', min: 0, max: 100 },
  { key: 'business', label: 'Giá trị kinh doanh', min: 0, max: 100 },
] as const;

type Draft = Omit<RecommendationSettings, 'defaultLimit' | 'maxPerBrandScale' | 'weights'> & {
  readonly limits: Readonly<Record<(typeof LIMITS)[number]['key'], number | null>>;
  readonly weights: Readonly<Record<(typeof WEIGHTS)[number]['key'], number | null>>;
};

const draftOf = ({ defaultLimit, maxPerBrandScale, ...same }: RecommendationSettings): Draft => ({
  ...same,
  limits: { defaultLimit, maxPerBrandScale },
});

/** What decides the order of recommended products. */
export const SettingsForm = ({ settings }: { readonly settings: RecommendationSettings }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [draft, setDraft] = useState(() => draftOf(settings));
  const [isChecked, setIsChecked] = useState(false);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const { limits, weights, ...same } = draft;
    const wholeLimits = completeValues(LIMITS, limits);
    const wholeWeights = completeValues(WEIGHTS, weights);
    if (!wholeLimits || !wholeWeights) return;
    const body = { ...same, ...wholeLimits, weights: wholeWeights };
    await write(async () => {
      setDraft(draftOf(bodyOf(await shopApi.PUT('/api/v1/admin/recommendations/settings', { body }))));
      notify({ tone: 'success', title: 'Đã lưu cách gợi ý sản phẩm.' });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {SWITCHES.map(({ key, label }) => (
        <Checkbox
          key={key}
          label={label}
          checked={draft[key]}
          onCheckedChange={(checked) => {
            setDraft({ ...draft, [key]: checked === true });
          }}
        />
      ))}
      <WholeFields
        fields={LIMITS}
        values={draft.limits}
        isChecked={isChecked}
        onChange={(key, value) => {
          setDraft({ ...draft, limits: { ...draft.limits, [key]: value } });
        }}
      />
      <fieldset className="flex min-w-0 flex-col gap-4 border-t border-ivory-line pt-4 dark:border-strokedark">
        <legend className="float-left text-sm font-semibold">Trọng số xếp hạng (0 đến 100)</legend>
        <p className="text-sm text-muted dark:text-bodydark">Chỉ tỉ lệ giữa các số là quan trọng.</p>
        <WholeFields
          fields={WEIGHTS}
          values={draft.weights}
          isChecked={isChecked}
          onChange={(key, value) => {
            setDraft({ ...draft, weights: { ...draft.weights, [key]: value } });
          }}
        />
      </fieldset>
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Lưu cài đặt
      </Button>
      <Button
        variant="secondary"
        disabled={isBusy}
        onClick={() => {
          setDraft(draftOf(DEFAULT_RECOMMENDATION_SETTINGS));
        }}
      >
        Điền lại số mặc định
      </Button>
    </form>
  );
};
