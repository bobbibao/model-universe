import { Button, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { completeValues, WholeFields } from '../../../components/forms/whole-fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { ProductRow } from '../../products/utils/product';
import { ProductPicker } from '../../products/components/product-picker';

const COST_FIELD = [{ key: 'pointsCost', label: 'Điểm cần đổi', min: 1, max: 999_999_999 }] as const;
const TITLE_MAX = 255;
const titleError = (title: string): string | undefined => (title.trim() ? undefined : 'Nhập tên quà.');

/** Offers a product of the shop for points. */
export const AddGiftForm = () => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [product, setProduct] = useState<ProductRow>();
  const [values, setValues] = useState<{ readonly pointsCost: number | null }>({ pointsCost: null });
  const [titleVi, setTitleVi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const add = async (): Promise<void> => {
    setIsChecked(true);
    const complete = completeValues(COST_FIELD, values);
    if (!product || !complete || titleError(titleVi) || titleError(titleEn)) return;
    const body = { productId: product.id, ...complete, titleVi: titleVi.trim(), titleEn: titleEn.trim() };
    const { isDone } = await write(async () => {
      bodyOf(await shopApi.POST('/api/v1/admin/loyalty/gifts', { body }));
    });
    if (!isDone) return;
    notify({ tone: 'success', title: `Khách đổi được quà ${body.titleVi}.` });
    setProduct(undefined);
    setValues({ pointsCost: null });
    setTitleVi('');
    setTitleEn('');
    setIsChecked(false);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      {product ? (
        <p className="text-sm wrap-anywhere">
          <span className="font-medium">{product.name}</span> · Tồn {product.stock}
        </p>
      ) : null}
      <ProductPicker
        label={product ? 'Chọn sản phẩm khác' : 'Sản phẩm làm quà'}
        onPick={(picked) => {
          setProduct(picked);
          setTitleVi(picked.name);
          setTitleEn(picked.name);
        }}
      />
      {isChecked && !product ? <Alert>Chọn sản phẩm làm quà.</Alert> : null}
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-3">
        <WholeFields
          fields={COST_FIELD}
          values={values}
          isChecked={isChecked}
          onChange={(key, value) => {
            setValues({ [key]: value });
          }}
        />
        <TextField
          label="Tên quà tiếng Việt"
          isRequired
          maxLength={TITLE_MAX}
          value={titleVi}
          error={isChecked ? titleError(titleVi) : undefined}
          onValueChange={setTitleVi}
        />
        <TextField
          label="Tên quà tiếng Anh"
          isRequired
          maxLength={TITLE_MAX}
          value={titleEn}
          error={isChecked ? titleError(titleEn) : undefined}
          onValueChange={setTitleEn}
        />
      </div>
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" className="self-start" isLoading={isBusy}>
        Thêm quà
      </Button>
    </form>
  );
};
