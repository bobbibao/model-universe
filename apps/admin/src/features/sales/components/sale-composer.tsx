import { discountedPriceVnd, MAX_SALE_PERCENT, slugify } from '@mu/domain';
import { Badge, Button, Checkbox, FormPageSection, formatVnd, Image, SearchBox, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { DateTimeField, TextAreaField, TextField } from '../../../components/forms/fields';
import { instantOf, shopClock } from '../../../lib/dates/shop-clock';
import { useWrite } from '../../../hooks/use-write';
import { type SaleCandidate, startSale } from '../utils/sale';

const TITLE_MAX = 120;
const MESSAGE_MAX = 1000;
const OLD_DAYS = 60;
const WEEK_MS = 7 * 86_400_000;
const PRESETS = [10, 12, 15, 20, 25] as const;

interface ICandidateRowProps {
  readonly candidate: SaleCandidate;
  readonly percent: number;
  readonly isChosen: boolean;
  readonly onChange: (isChosen: boolean) => void;
}

const CandidateRow = ({ candidate, percent, isChosen, onChange }: ICandidateRowProps) => {
  const { name, sku, imageUrl, stock, ageDays, listPriceVnd, discountPercent, maximumPercent } = candidate;
  const isTooDeep = maximumPercent < percent;
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <Checkbox
        aria-label={name}
        checked={isChosen}
        disabled={maximumPercent === 0}
        onCheckedChange={(checked) => {
          onChange(checked === true);
        }}
      />
      <Image
        src={imageUrl}
        alt=""
        fit="contain"
        className="size-full"
        containerClassName="size-12 shrink-0 rounded-control bg-fill"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium wrap-anywhere">{name}</p>
          <p className="text-xs text-muted dark:text-bodydark">
            {sku} · còn {stock} · {ageDays} ngày trong kho
          </p>
          <p className="text-xs">
            {formatVnd(listPriceVnd)}
            {percent >= 1 ? `, sale còn ${formatVnd(discountedPriceVnd(listPriceVnd, percent))}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5 sm:flex-col sm:items-end">
          {discountPercent > 0 ? <Badge tone="info">Đang giảm {discountPercent}%</Badge> : null}
          <Badge tone={isTooDeep ? 'warning' : 'success'}>
            {maximumPercent === 0 ? 'Không giảm được' : `Giảm tối đa ${maximumPercent}%`}
          </Badge>
        </div>
      </div>
    </li>
  );
};

interface ISaleComposerProps {
  readonly candidates: readonly SaleCandidate[];
  readonly onSaved: () => Promise<void>;
}

/** One discount on some goods for some time. The server keeps the floor of the profit whatever is chosen here. */
export const SaleComposer = ({ candidates, onSaved }: ISaleComposerProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [chosenIds, setChosenIds] = useState<ReadonlySet<number>>(new Set());
  const [search, setSearch] = useState('');
  const [isOldOnly, setIsOldOnly] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [percentText, setPercentText] = useState('10');
  const [from, setFrom] = useState(() => shopClock(new Date()));
  const [to, setTo] = useState(() => shopClock(new Date(Date.now() + WEEK_MS)));
  const [isChecked, setIsChecked] = useState(false);

  const percent = Number(percentText);
  const isPercentRight = percent >= 1 && percent <= MAX_SALE_PERCENT;
  const wanted = slugify(search);
  const shown = candidates.filter(
    ({ name, sku, scale, ageDays }) =>
      (!isOldOnly || ageDays >= OLD_DAYS) && slugify(`${name} ${sku} ${scale ?? ''}`).includes(wanted),
  );
  const fitting = shown.filter(({ maximumPercent }) => maximumPercent >= percent);
  const chosen = candidates.filter(({ productId }) => chosenIds.has(productId));
  const tooDeep = chosen.filter(({ maximumPercent }) => maximumPercent < percent);
  const errors = {
    title: title.trim() ? undefined : 'Hãy đặt tên sự kiện.',
    percent: isPercentRight ? undefined : `Từ 1 đến ${MAX_SALE_PERCENT}%.`,
    to: from && to && to > from ? undefined : 'Giờ kết thúc phải sau giờ bắt đầu.',
    goods:
      chosen.length === 0
        ? 'Hãy chọn ít nhất một sản phẩm.'
        : tooDeep.length > 0
          ? `${tooDeep.length} sản phẩm đã chọn không giảm được tới ${percent}%.`
          : undefined,
  };
  const shownErrors: Partial<typeof errors> = isChecked ? errors : {};

  const publish = async (): Promise<void> => {
    setIsChecked(true);
    if (Object.values(errors).some(Boolean)) return;
    const plan = {
      ...{ title: title.trim(), description: message.trim(), percent },
      productIds: chosen.map(({ productId }) => productId),
      ...{ startsAt: instantOf(from), endsAt: instantOf(to) },
    };
    await write(async () => {
      await startSale({ ...plan, requestKey: headersFor(plan)['idempotency-key'] });
      await onSaved();
      notify({ tone: 'success', title: 'Đã lưu sự kiện. Giá sale hiện trên cửa hàng khi tới giờ bắt đầu.' });
      setChosenIds(new Set());
      setTitle('');
      setMessage('');
      setIsChecked(false);
    });
  };

  return (
    <form
      noValidate
      className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
      onSubmit={(event) => {
        event.preventDefault();
        void publish();
      }}
    >
      <FormPageSection title="Sản phẩm" description={`Đã chọn ${chosen.length} sản phẩm.`} className="p-4 sm:p-5">
        <SearchBox
          aria-label="Tìm sản phẩm"
          placeholder="Tên, SKU hoặc tỉ lệ"
          value={search}
          onValueChange={setSearch}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Checkbox
            label={`Trong kho từ ${OLD_DAYS} ngày`}
            checked={isOldOnly}
            onCheckedChange={(checked) => {
              setIsOldOnly(checked === true);
            }}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={!isPercentRight || fitting.length === 0}
            onClick={() => {
              setChosenIds((current) => new Set([...current, ...fitting.map(({ productId }) => productId)]));
            }}
          >
            Chọn {fitting.length} sản phẩm giảm được
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={chosenIds.size === 0}
            onClick={() => {
              setChosenIds(new Set());
            }}
          >
            Bỏ chọn hết
          </Button>
        </div>
        {shown.length === 0 ? <p className="text-sm">Không có sản phẩm nào khớp.</p> : null}
        <ul
          aria-label="Sản phẩm có thể giảm giá"
          tabIndex={0}
          className="relative max-h-[34rem] divide-y divide-ivory-line overflow-y-auto dark:divide-strokedark"
        >
          {shown.map((candidate) => (
            <CandidateRow
              key={candidate.productId}
              candidate={candidate}
              percent={percent}
              isChosen={chosenIds.has(candidate.productId)}
              onChange={(isChosen) => {
                setChosenIds((current) => {
                  const next = new Set(current);
                  if (isChosen) next.add(candidate.productId);
                  else next.delete(candidate.productId);
                  return next;
                });
              }}
            />
          ))}
        </ul>
      </FormPageSection>
      <FormPageSection title="Sự kiện" className="p-4 sm:p-5">
        <TextField
          label="Tên sự kiện"
          isRequired
          maxLength={TITLE_MAX}
          placeholder="Cuối tuần lên kit mới"
          value={title}
          error={shownErrors.title}
          onValueChange={setTitle}
        />
        <TextAreaField
          label="Lời giới thiệu"
          rows={2}
          maxLength={MESSAGE_MAX}
          value={message}
          onValueChange={setMessage}
        />
        <TextField
          label="Mức giảm (%)"
          isRequired
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          value={percentText}
          error={shownErrors.percent}
          onValueChange={(text) => {
            setPercentText(text.replace(/\D/g, ''));
          }}
        />
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Mức giảm hay dùng">
          {PRESETS.map((preset) => (
            <Button
              key={preset}
              size="sm"
              variant={percent === preset ? 'primary' : 'secondary'}
              aria-pressed={percent === preset}
              onClick={() => {
                setPercentText(String(preset));
              }}
            >
              {preset}%
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DateTimeField label="Bắt đầu" isRequired value={from} onValueChange={setFrom} />
          <DateTimeField label="Kết thúc" isRequired value={to} error={shownErrors.to} onValueChange={setTo} />
        </div>
        <p className="text-xs text-muted dark:text-bodydark">
          Khi lưu, hệ thống tính lại theo giá vốn lúc đó và chỉ nhận mức giảm còn giữ ít nhất 80% lợi nhuận chuẩn.
        </p>
        {shownErrors.goods ? <Alert>{shownErrors.goods}</Alert> : null}
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Lên lịch sự kiện
        </Button>
      </FormPageSection>
    </form>
  );
};
