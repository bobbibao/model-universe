import type { operations } from '@mu/api-client';
import { Button, FormPage, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, useLoaderData, useNavigate, useOutletContext } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { IAdminSession } from '../../session/utils/session';
import { lastList, RETURN_STATE } from '../utils/list-place';
import { NO_PICTURES, uploadPictures } from '../utils/pictures';
import { PicturesField } from '../components/pictures-field';
import { productPath } from '../utils/product';
import { bodyOfDraft, EMPTY_DRAFT, errorsOfNew } from '../utils/product-draft';
import { loadProductChoices, ProductFields } from '../components/product-fields';
import { ProductPicker } from '../components/product-picker';

type AddRequest = operations['AdminProductController_add_v1']['requestBody']['content']['application/json'];

export { loadProductChoices as loader };

export const Page = () => {
  const choices = useLoaderData<typeof loadProductChoices>();
  const { role } = useOutletContext<IAdminSession>();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const fields = useRef<HTMLFieldSetElement>(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [pictures, setPictures] = useState(NO_PICTURES);
  const [isChecked, setIsChecked] = useState(false);
  const { question, release } = useUnsavedGuard(draft !== EMPTY_DRAFT || pictures !== NO_PICTURES);

  const errors = errorsOfNew(draft);
  const hasErrors = Object.keys(errors).length > 0 || !pictures.main;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const { main, gallery } = pictures;
    if (hasErrors || !main) {
      focusFirstError(fields);
      return;
    }
    await write(async () => {
      const [uploadedMain = main, ...uploadedGallery] = await uploadPictures([main, ...gallery]);
      // What is uploaded stays uploaded when the product itself is refused.
      setPictures({ main: uploadedMain, gallery: uploadedGallery });
      const request: AddRequest = {
        ...bodyOfDraft(draft),
        imageUrl: uploadedMain.url,
        images: uploadedGallery.map(({ url }) => url),
      };
      const { id, name } = bodyOf(
        await shopApi.POST('/api/v1/admin/products', { body: request, params: { header: headersFor(request) } }),
      );
      release();
      await navigate(productPath(id));
      notify({ tone: 'success', title: `Đã tạo ${name}.` });
    });
  };

  return (
    <>
      <FormPage
        title="Thêm sản phẩm"
        subtitle="Sản phẩm mới có tồn kho 0; hàng vào kho qua phiếu nhập."
        contentClassName="space-y-4"
        isSubmitting={isBusy}
        banner={
          <details className="rounded-card border border-ivory-line bg-surface px-4 py-2.5 text-sm shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
            <summary className="cursor-pointer py-0.5 font-medium">Mẫu đã có trong cửa hàng?</summary>
            <p className="mt-2 mb-3">Mở sản phẩm của mẫu đó rồi thêm tổ hợp, để giữ thông tin mẫu và ảnh.</p>
            <ProductPicker
              label="Sản phẩm của mẫu"
              onPick={({ id }) => {
                void navigate(productPath(id));
              }}
            />
          </details>
        }
        footerActions={
          <>
            <Button asChild variant="ghost">
              <Link to={lastList()} state={RETURN_STATE}>
                Thoát
              </Link>
            </Button>
            <Button type="submit" isLoading={isBusy}>
              Tạo sản phẩm
            </Button>
          </>
        }
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset ref={fields} disabled={isBusy} className="flex min-w-0 flex-col gap-4">
          <ProductFields
            isNew
            draft={draft}
            onChange={(change) => {
              setDraft((current) => ({ ...current, ...change }));
            }}
            errors={isChecked ? errors : {}}
            choices={choices}
            pictures={
              <PicturesField
                pictures={pictures}
                onChange={setPictures}
                error={isChecked && !pictures.main ? 'Vui lòng chọn ảnh chính.' : undefined}
              />
            }
            canPublish={role === 'ADMIN'}
          />
        </fieldset>
        {problem ? <Alert>{problem}</Alert> : null}
      </FormPage>
      {question}
    </>
  );
};
