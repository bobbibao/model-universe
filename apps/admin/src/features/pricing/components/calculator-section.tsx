import type { operations } from '@mu/api-client';
import { Badge, Button, Checkbox, FormPageSection, Money } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { percentText } from '../../../lib/utils/percent';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { tierText } from '../utils/price';

type Calculation = operations['AdminCouponsController_calculate_v1']['responses'][200]['content']['application/json'];

const Limits = ({ limits }: { readonly limits: NonNullable<Calculation['limits']> }) => (
  <div className="space-y-4 text-sm">
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {[
        { label: 'Lợi nhuận chuẩn (giảm 10%)', amountVnd: limits.standardProfitVnd },
        { label: 'Lợi nhuận tối thiểu phải giữ', amountVnd: limits.minimumProfitVnd },
        { label: 'Khách phải trả ít nhất', amountVnd: limits.minimumPaymentVnd },
        {
          label: `Giảm tối đa an toàn (${percentText(limits.maximumDiscountBps)})`,
          amountVnd: limits.maximumDiscountVnd,
        },
      ].map(({ label, amountVnd }) => (
        <div key={label}>
          <dt className="text-muted dark:text-bodydark">{label}</dt>
          <dd>
            <Money amountVnd={amountVnd} />
          </dd>
        </div>
      ))}
    </dl>
    <div className="relative overflow-x-auto" role="region" aria-label="Các mức giảm" tabIndex={0}>
      <table className="w-full text-left whitespace-nowrap">
        <thead>
          <tr className="text-xs text-muted dark:text-bodydark">
            {['Mức', 'Tiền giảm', 'Lợi nhuận', 'Kết quả', 'Cộng được hạng'].map((heading) => (
              <th key={heading} className="py-2 pr-4 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ivory-line dark:divide-strokedark">
          {limits.percents.map(({ percent, discountVnd, profitVnd, isAllowed, stacksWith }) => (
            <tr key={percent}>
              <th scope="row" className="py-2 pr-4 font-medium">
                {percent}%
              </th>
              <td className="py-2 pr-4">
                <Money amountVnd={discountVnd} size="sm" />
              </td>
              <td className="py-2 pr-4">
                <Money amountVnd={profitVnd} size="sm" />
              </td>
              <td className="py-2 pr-4">
                <Badge tone={isAllowed ? 'success' : 'danger'}>{isAllowed ? 'Đạt' : 'Không đạt'}</Badge>
              </td>
              <td className="min-w-40 py-2 whitespace-normal">{stacksWith.map(tierText).join(', ') || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

/** From a buyback price to selling prices, and what a voucher may take off one product. */
export const CalculatorSection = () => {
  const { write, isBusy, problem } = useWrite();
  const [buybackVnd, setBuybackVnd] = useState<number | null>(null);
  const [targetMemberVnd, setTargetMemberVnd] = useState<number | null>(null);
  const [unitCostVnd, setUnitCostVnd] = useState<number | null>(null);
  const [isBasket, setIsBasket] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [result, setResult] = useState<Calculation>();
  const isEmpty = !buybackVnd && !targetMemberVnd;

  const calculate = async (): Promise<void> => {
    setIsChecked(true);
    if (isEmpty) return;
    const query = {
      ...(buybackVnd && { buybackVnd: String(buybackVnd) }),
      ...(targetMemberVnd && { targetMemberVnd: String(targetMemberVnd) }),
      ...(unitCostVnd && { unitCostVnd: String(unitCostVnd) }),
      ...(isBasket && { isBasket: 'true' }),
    };
    await write(async () => {
      setResult(bodyOf(await shopApi.GET('/api/v1/admin/coupons/calculator', { params: { query } })));
    });
  };

  return (
    <FormPageSection title="Máy tính giá" description="Chỉ tính thử, không lưu và không đổi giá sản phẩm nào.">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void calculate();
        }}
      >
        <MoneyField
          label="Giá thu B"
          hint="Để xem giá bán thực S tương ứng."
          valueVnd={buybackVnd}
          error={isChecked && isEmpty ? 'Nhập giá thu hoặc giá bán thực.' : undefined}
          onValueVndChange={setBuybackVnd}
        />
        <MoneyField
          label="Giá bán thực S (giá thành viên)"
          hint="Để xem giá web R."
          valueVnd={targetMemberVnd}
          onValueVndChange={setTargetMemberVnd}
        />
        <MoneyField
          label="Giá vốn C, gồm chi phí"
          hint="Nhập cùng S để xem voucher giảm được bao nhiêu."
          valueVnd={unitCostVnd}
          onValueVndChange={setUnitCostVnd}
        />
        <Checkbox
          label="Giỏ từ hai sản phẩm (giữ ít nhất 78% lợi nhuận chuẩn thay vì 80%)"
          checked={isBasket}
          onCheckedChange={(checked) => {
            setIsBasket(checked === true);
          }}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Tính
        </Button>
      </form>
      {result ? (
        <div className="space-y-4" role="status">
          {buybackVnd && result.resaleCandidates.length === 0 ? (
            <p className="text-sm">Không có S nào ứng với đúng giá thu này.</p>
          ) : null}
          {result.resaleCandidates.length > 0 ? (
            <div className="space-y-1 text-sm">
              <h3 className="font-semibold">Giá bán thực S cho giá thu này</h3>
              <ul>
                {result.resaleCandidates.map(({ sellingPriceVnd, marginVnd }) => (
                  <li key={sellingPriceVnd}>
                    <Money amountVnd={sellingPriceVnd} size="sm" />, chênh lệch{' '}
                    <Money amountVnd={marginVnd} size="sm" />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.memberPrice ? (
            <p className="text-sm">
              Giá web R là <Money amountVnd={result.memberPrice.listPriceVnd} size="sm" />, thành viên trả{' '}
              <Money amountVnd={result.memberPrice.memberPriceVnd} size="sm" />.
            </p>
          ) : null}
          {result.limits ? <Limits limits={result.limits} /> : null}
        </div>
      ) : null}
    </FormPageSection>
  );
};
