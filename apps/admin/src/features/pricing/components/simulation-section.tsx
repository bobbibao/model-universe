import type { operations } from '@mu/api-client';
import { Button, FormPageSection, Money } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { percentText } from '../../../lib/utils/percent';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { refusalText } from '../utils/price';

type Simulation = operations['AdminCouponsController_simulate_v1']['responses'][200]['content']['application/json'];

const Result = ({ simulation }: { readonly simulation: Simulation }) => {
  const { coupon, evaluated, eligible, stacking, refusals, samples } = simulation;
  return (
    <div className="space-y-4 text-sm" role="status">
      <p className="font-semibold">
        {coupon.code} · giảm {coupon.discountPercent}%
        {coupon.maxDiscountVnd ? (
          <>
            , tối đa <Money amountVnd={coupon.maxDiscountVnd} size="sm" />
          </>
        ) : null}
      </p>
      <ul className="space-y-1">
        <li>
          {eligible}/{evaluated} sản phẩm còn hàng dùng được mã, {stacking} cộng được ưu đãi hạng cao nhất.
        </li>
        <li>{simulation.betterThanStandard} sản phẩm được giảm nhiều hơn mã 10%.</li>
        <li>
          Giảm trung bình <Money amountVnd={simulation.averageDiscountVnd} size="sm" />.
        </li>
        <li>
          Lợi nhuận theo giá thu quy chuẩn khi bán mỗi sản phẩm một chiếc:{' '}
          <Money amountVnd={simulation.profitVnd} size="sm" />, kém mức chuẩn {percentText(simulation.profitLossBps)}.
        </li>
      </ul>
      {Object.keys(refusals).length > 0 ? (
        <div>
          <h3 className="font-semibold">Vì sao không dùng được</h3>
          <ul>
            {Object.entries(refusals).map(([reason, count]) => (
              <li key={reason}>
                {refusalText(reason)}: {count} sản phẩm
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Alert tone={simulation.isFitForCatalogue ? 'info' : 'warning'}>
        {simulation.isFitForCatalogue
          ? 'Mã này dùng rộng cho danh mục được.'
          : 'Không nên áp dụng cho toàn danh mục: phần lớn sản phẩm không đạt điều kiện.'}
      </Alert>
      {samples.length > 0 ? (
        <div>
          <h3 className="font-semibold">Ví dụ</h3>
          <ul className="divide-y divide-ivory-line dark:divide-strokedark">
            {samples.map(({ sku, name, priceVnd, voucherBuybackVnd, discountVnd, profitVnd, profitLossBps }) => (
              <li key={sku} className="py-2">
                <span className="font-medium wrap-anywhere">{name}</span>
                <span className="block text-muted dark:text-bodydark">
                  Giá <Money amountVnd={priceVnd} size="sm" />, giá thu quy chuẩn{' '}
                  {voucherBuybackVnd === null ? 'chưa thiết lập' : <Money amountVnd={voucherBuybackVnd} size="sm" />},
                  giảm <Money amountVnd={discountVnd} size="sm" />, còn lãi <Money amountVnd={profitVnd} size="sm" />{' '}
                  (kém {percentText(profitLossBps)})
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

/** What a code would do to every product in stock. */
export const SimulationSection = () => {
  const { write, isBusy, problem } = useWrite();
  const [text, setText] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [simulation, setSimulation] = useState<Simulation>();
  const code = text.trim();

  const simulate = async (): Promise<void> => {
    setIsChecked(true);
    if (!code) return;
    setSimulation(undefined);
    await write(async () => {
      const path = '/api/v1/admin/coupons/{code}/simulation';
      setSimulation(bodyOf(await shopApi.GET(path, { params: { path: { code } } })));
    });
  };

  return (
    <FormPageSection
      title="Thử một mã ưu đãi"
      description="Tính mã trên từng sản phẩm còn hàng như một đơn một sản phẩm, với các ngưỡng lợi nhuận đang áp dụng."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void simulate();
        }}
      >
        <TextField
          label="Mã ưu đãi"
          isRequired
          autoComplete="off"
          maxLength={64}
          placeholder="SALE10"
          value={text}
          error={isChecked && !code ? 'Hãy nhập mã.' : undefined}
          onValueChange={setText}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Tính thử
        </Button>
      </form>
      {simulation ? <Result simulation={simulation} /> : null}
    </FormPageSection>
  );
};
