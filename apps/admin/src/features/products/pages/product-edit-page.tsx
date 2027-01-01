import { Button, ConfirmDialog, FormPage, Money, Tabs, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigate,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useRescueFocus, useReturnFocus } from '../../../lib/focus/focus-management';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { type IAdminSession, maySettleDisputes } from '../../session/utils/session';
import { ModelProducts } from '../components/model-products';
import { OwnershipSection } from '../components/ownership-section';
import { lastList, RETURN_STATE } from '../utils/list-place';
import { picturesOf, uploadPictures } from '../utils/pictures';
import { PicturesField } from '../components/pictures-field';
import { photoTextPath } from '../../marketing/utils/photo-text';
import { loadProduct, type Product } from '../utils/product';
import { bodyOfDraft, changedFields, draftOf, errorsOf, type IProductDraft } from '../utils/product-draft';
import { type IProductChoices, loadProductChoices, ProductFields } from '../components/product-fields';
import { ProductStatus } from '../components/product-status';
import { StockLots } from '../components/stock-lots';
import { StockSection } from '../components/stock-section';
import { loadAdjustments } from '../utils/stock-adjustment';
import { recordId } from '../../../lib/api/record-id';

const PATH = '/api/v1/admin/products/{productId}';

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const id = recordId(params.productId);
  const [product, choices, adjustments] = await Promise.all([
    loadProduct(id),
    loadProductChoices(),
    loadAdjustments(id),
  ]);
  return { product, choices, adjustments };
};

export const Page = () => {
  const { product, choices, adjustments } = useLoaderData<typeof loader>();
  const session = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const [search] = useSearchParams();
  const isAdmin = session.role === 'ADMIN';
  const isOfShop = product.partnerId === null;
  return (
    <div className="flex flex-col gap-4">
      <ProductEditor key={product.id} product={product} choices={choices} isAdmin={isAdmin} />
      {isOfShop ? (
        <Tabs
          listLabel="Tồn kho, tổ hợp và nhận cọc"
          defaultValue={isAdmin && search.get('tab') === 'lots' ? 'lots' : 'stock'}
          items={[
            {
              value: 'stock',
              label: `Tồn kho (${product.stock})`,
              content: (
                <StockSection product={product} adjustments={adjustments} canAdjust={isAdmin} onChanged={revalidate} />
              ),
            },
            ...(isAdmin
              ? [
                  {
                    value: 'lots',
                    label: 'Bán hàng theo lô',
                    content: <StockLots key={product.id} product={product} />,
                  },
                ]
              : []),
            {
              value: 'variants',
              label: 'Tổ hợp của mẫu',
              content: (
                <ModelProducts
                  key={product.id}
                  product={product}
                  choices={choices}
                  isAdmin={isAdmin}
                  onChanged={revalidate}
                />
              ),
            },
            {
              value: 'ownership',
              label: 'Nhận cọc giữ hàng',
              content: (
                <OwnershipSection product={product} canVerify={maySettleDisputes(session)} onChanged={revalidate} />
              ),
            },
          ]}
        />
      ) : null}
    </div>
  );
};

/** Why the form cannot be changed; `undefined` when it can. */
const lockOf = (product: Product, isAdmin: boolean): string | undefined => {
  if (product.partnerId !== null) return 'Đối tác quản lý sản phẩm này trong tin bán của họ.';
  if (!isAdmin && !product.isArchived && product.listingStatus === 'published')
    return 'Sản phẩm đang bán. Chỉ quản trị viên sửa được; hãy nhờ quản trị viên nếu cần thay đổi.';
  return undefined;
};

const savedBody = (draft: IProductDraft, { main, gallery }: ReturnType<typeof picturesOf>) => ({
  ...bodyOfDraft(draft),
  imageUrl: main?.url ?? '',
  images: gallery.map(({ url }) => url),
});

interface IProductEditorProps {
  readonly product: Product;
  readonly choices: IProductChoices;
  readonly isAdmin: boolean;
}

const ProductEditor = ({ product, choices, isAdmin }: IProductEditorProps) => {
  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const fields = useRef<HTMLFieldSetElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => draftOf(product));
  const [pictures, setPictures] = useState(() => picturesOf(product));
  const [isChecked, setIsChecked] = useState(false);
  const [question, setQuestion] = useState<'publish' | 'archive'>();

  useReturnFocus(question !== undefined, page);

  const lock = lockOf(product, isAdmin);
  const before = savedBody(draftOf(product), picturesOf(product));
  const changes = changedFields(before, savedBody(draft, pictures));
  const hasChanges = Object.keys(changes).length > 0;
  const armFocus = useRescueFocus(page, `${product.updatedAt}:${String(hasChanges)}`);
  const guard = useUnsavedGuard(hasChanges);
  const errors = errorsOf(draft);
  const { importPriceVnd } = product;
  const isBelowCost = draft.sellingPriceVnd !== null && draft.sellingPriceVnd < importPriceVnd;

  const reset = (from: Product): void => {
    setDraft(draftOf(from));
    setPictures(picturesOf(from));
    setIsChecked(false);
  };

  const save = async (): Promise<void> => {
    await write(async () => {
      const { main, gallery } = pictures;
      const [uploadedMain, ...uploadedGallery] = main ? await uploadPictures([main, ...gallery]) : [];
      const uploaded = { main: uploadedMain ?? null, gallery: uploadedGallery };
      setPictures(uploaded);
      const saved = bodyOf(
        await shopApi.PATCH(PATH, {
          params: { path: { productId: product.id } },
          body: {
            ...changedFields(before, savedBody(draft, uploaded)),
            ...(changes.sellingPriceVnd !== undefined && { expectedListPriceVnd: product.listPriceVnd }),
          },
        }),
      );
      armFocus();
      await revalidate();
      reset(saved);
      notify({ tone: 'success', title: 'Đã lưu thay đổi.' });
    });
  };

  const check = async (): Promise<void> => {
    setIsChecked(true);
    if (Object.keys(errors).length > 0 || !pictures.main) focusFirstError(fields);
    else if (changes.isArchived === false) setQuestion('publish');
    else await save();
  };

  const archive = async (): Promise<void> => {
    await write(async () => {
      assertDone(await shopApi.DELETE(PATH, { params: { path: { productId: product.id } } }));
      guard.release();
      await navigate(lastList(), { state: RETURN_STATE });
      notify({ tone: 'success', title: `Đã ngừng bán ${product.name}.` });
    });
  };

  return (
    <>
      <FormPage
        ref={page}
        title={product.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            #{product.id} · {product.sku} · Đã bán {product.sold}
            <ProductStatus {...product} />
          </span>
        }
        actions={
          <>
            <Button asChild variant="ghost">
              <Link to={lastList()} state={RETURN_STATE}>
                Về danh sách
              </Link>
            </Button>
            {isAdmin && product.partnerId === null ? (
              <Button asChild variant="secondary">
                <Link to={photoTextPath(product.id)}>Chữ trên ảnh đăng</Link>
              </Button>
            ) : null}
            {isAdmin && !lock && !product.isArchived ? (
              <Button
                variant="danger"
                disabled={isBusy}
                onClick={() => {
                  setQuestion('archive');
                }}
              >
                Ngừng bán
              </Button>
            ) : null}
          </>
        }
        banner={
          <div className="flex flex-col gap-3">
            {lock ? <Alert tone="info">{lock}</Alert> : null}
            {product.needsReview ? (
              <Alert tone="warning">
                Sản phẩm cũ chưa xếp loại. Hãy kiểm tra loại hàng và tình trạng rồi lưu để xác nhận.
              </Alert>
            ) : null}
            {product.requiresIntake ? (
              <Alert tone="info">Món hàng từ thu mua hoặc cầm cố: công bố nó từ hồ sơ của món đó.</Alert>
            ) : null}
          </div>
        }
        isSubmitting={isBusy}
        statusText={lock ? undefined : hasChanges ? 'Có thay đổi chưa lưu.' : 'Mọi thay đổi đã được lưu.'}
        footerActions={
          lock ? undefined : (
            <>
              <Button
                variant="ghost"
                disabled={!hasChanges || isBusy}
                onClick={() => {
                  reset(product);
                }}
              >
                Hủy thay đổi
              </Button>
              <Button type="submit" isLoading={isBusy} disabled={!hasChanges && !product.needsReview}>
                Lưu thay đổi
              </Button>
            </>
          )
        }
        onSubmit={(event) => {
          event.preventDefault();
          void check();
        }}
      >
        <fieldset ref={fields} disabled={isBusy || lock !== undefined} className="flex min-w-0 flex-col gap-6">
          <ProductFields
            draft={draft}
            onChange={(change) => {
              setDraft((current) => ({ ...current, ...change }));
            }}
            errors={isChecked ? errors : {}}
            choices={choices}
            isIdentityLocked={product.isIdentityLocked}
            canPublish={isAdmin || lock !== undefined}
            pictures={
              <PicturesField
                pictures={pictures}
                onChange={setPictures}
                error={isChecked && !pictures.main ? 'Vui lòng chọn ảnh chính.' : undefined}
                isDisabled={lock !== undefined}
              />
            }
            prices={
              <>
                <dl className="divide-y divide-mist-line rounded-2xl bg-mist-veil px-4 py-1.5 text-sm">
                  <Price label="Giá web R" amountVnd={product.listPriceVnd} />
                  <Price label="Giá thu mua" amountVnd={product.buybackPriceVnd} />
                  <Price label="Giá vốn theo chứng từ" amountVnd={importPriceVnd} />
                </dl>
                {changes.sellingPriceVnd === undefined ? null : (
                  <Alert tone="info">Giá web và giá thu mua được tính lại khi lưu.</Alert>
                )}
                {isBelowCost ? <Alert tone="warning">Giá bán đang thấp hơn giá vốn.</Alert> : null}
              </>
            }
          />
        </fieldset>
        {problem ? <Alert>{problem}</Alert> : null}
      </FormPage>
      <ConfirmDialog
        isOpen={question === 'publish'}
        onOpenChange={() => {
          setQuestion(undefined);
        }}
        title={`Đăng bán ${product.name}?`}
        description="Khách sẽ thấy sản phẩm này trên cửa hàng ngay sau khi lưu."
        confirmLabel="Lưu và đăng bán"
        onConfirm={save}
      />
      <ConfirmDialog
        isOpen={question === 'archive'}
        onOpenChange={() => {
          setQuestion(undefined);
        }}
        tone="danger"
        title={`Ngừng bán ${product.name}?`}
        description="Sản phẩm được ẩn khỏi cửa hàng. SKU, lịch sử kho và các đơn hàng cũ được giữ lại."
        confirmLabel="Ngừng bán"
        onConfirm={archive}
      />
      {guard.question}
    </>
  );
};

const Price = ({ label, amountVnd }: { readonly label: string; readonly amountVnd: number | null }) => (
  <div className="flex items-baseline justify-between gap-2 py-1.5">
    <dt className="text-xs text-muted dark:text-bodydark">{label}</dt>
    <dd className="font-semibold">{amountVnd === null ? 'Chưa có' : <Money amountVnd={amountVnd} size="sm" />}</dd>
  </div>
);
