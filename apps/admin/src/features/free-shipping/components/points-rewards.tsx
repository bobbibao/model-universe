import { Button, FormPageSection, Switch, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import {
  draftOf,
  type FreeShippingReward,
  type IRewardDraft,
  MAX_REWARDS,
  newRewardDraft,
  rewardErrorsOf,
  rewardOf,
  saveRewards,
} from '../utils/free-shipping';

interface IPointsRewardsProps {
  readonly rewards: readonly FreeShippingReward[];
  readonly onSaved: () => Promise<void>;
}

/** Free shipping for points. All of it is saved at once. */
export const PointsRewards = ({ rewards, onSaved }: IPointsRewardsProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [drafts, setDrafts] = useState<readonly IRewardDraft[]>(() => rewards.map(draftOf));
  const [isChecked, setIsChecked] = useState(false);
  const errorsOf = (draft: IRewardDraft) => rewardErrorsOf(draft, drafts);

  const change = (key: string, values: Partial<IRewardDraft>): void => {
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...values } : draft)));
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (drafts.some((draft) => Object.values(errorsOf(draft)).some(Boolean))) {
      focusFirstError(form);
      return;
    }
    await write(async () => {
      await saveRewards(drafts.map(rewardOf));
      await onSaved();
      notify({ tone: 'success', title: 'Đã lưu các mức đổi điểm.' });
    });
  };

  return (
    <FormPageSection
      title="Đổi điểm lấy freeship"
      description="Khách đổi điểm trong trang Điểm và quà. Mã đã đổi trước đó vẫn giữ nguyên khi bạn sửa ở đây."
    >
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {drafts.length === 0 ? (
          <p className="text-sm text-muted dark:text-bodydark">
            Chưa có mức nào. Khách chưa đổi điểm lấy freeship được.
          </p>
        ) : (
          <ul className="flex flex-col gap-4" aria-label="Các mức đổi điểm">
            {drafts.map((draft, index) => {
              const { key, maxShippingVnd, points, minOrderVnd, isActive } = draft;
              const errors = isChecked ? errorsOf(draft) : undefined;
              return (
                <li
                  key={key}
                  className="grid grid-cols-1 items-start gap-4 rounded-2xl border border-mist-line p-4 sm:grid-cols-3 dark:border-strokedark"
                >
                  <MoneyField
                    label="Giảm phí vận chuyển tới"
                    isRequired
                    valueVnd={maxShippingVnd}
                    error={errors?.maxShippingVnd}
                    onValueVndChange={(next) => {
                      change(key, { maxShippingVnd: next });
                    }}
                  />
                  <TextField
                    label="Số điểm"
                    isRequired
                    inputMode="numeric"
                    autoComplete="off"
                    value={points}
                    error={errors?.points}
                    onValueChange={(next) => {
                      change(key, { points: next.replaceAll(/\D/g, '') });
                    }}
                  />
                  <MoneyField
                    label="Đơn từ"
                    valueVnd={minOrderVnd}
                    onValueVndChange={(next) => {
                      change(key, { minOrderVnd: next });
                    }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-3">
                    <Switch
                      label={`Cho đổi mức ${index + 1}`}
                      checked={isActive}
                      onCheckedChange={(next) => {
                        change(key, { isActive: next });
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Bỏ mức ${index + 1}`}
                      onClick={() => {
                        setDrafts((current) => current.filter((other) => other.key !== key));
                      }}
                    >
                      Bỏ
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy || drafts.length >= MAX_REWARDS}
            onClick={() => {
              setDrafts((current) => [...current, newRewardDraft()]);
            }}
          >
            Thêm mức
          </Button>
          <Button type="submit" isLoading={isBusy}>
            Lưu các mức
          </Button>
        </div>
      </form>
    </FormPageSection>
  );
};
