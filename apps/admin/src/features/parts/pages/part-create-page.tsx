import { Button, FormPage, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, useLoaderData, useNavigate, useOutletContext } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { PicturesField } from '../../products/components/pictures-field';
import { NO_PICTURES, uploadPictures } from '../../products/utils/pictures';
import { type IAdminSession, partRightsOf } from '../../session/utils/session';
import { PartFields } from '../components/part-fields';
import { loadPartCategories, loadPartConditions, partPath } from '../utils/part';
import { addRequestOf, EMPTY_PART, errorsOf } from '../utils/part-draft';

export const loader = async () => {
  const [categories, conditions] = await Promise.all([loadPartCategories(), loadPartConditions()]);
  return { categories, conditions };
};

export const Page = () => {
  const { categories, conditions } = useLoaderData<typeof loader>();
  const rights = partRightsOf(useOutletContext<IAdminSession>());
  const navigate = useNavigate();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const fields = useRef<HTMLFieldSetElement>(null);
  const [draft, setDraft] = useState(EMPTY_PART);
  const [pictures, setPictures] = useState(NO_PICTURES);
  const [isChecked, setIsChecked] = useState(false);
  const { question, release } = useUnsavedGuard(draft !== EMPTY_PART || pictures !== NO_PICTURES);
  const errors = errorsOf(draft, pictures, conditions);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (Object.keys(errors).length > 0) {
      focusFirstError(fields);
      return;
    }
    await write(async () => {
      const { main, gallery } = pictures;
      const waiting = main ? [main, ...gallery] : gallery;
      const all = await uploadPictures(waiting, 'parts');
      const uploaded = main ? { main: all[0] ?? null, gallery: all.slice(1) } : { main, gallery: all };
      // What is uploaded stays uploaded when the part itself is refused.
      setPictures(uploaded);
      const body = addRequestOf(draft, uploaded);
      const { id, sku } = bodyOf(
        await shopApi.POST('/api/v1/admin/parts', { body, params: { header: headersFor(body) } }),
      );
      release();
      await navigate(partPath(id));
      notify({ tone: 'success', title: `Đã tạo đồ lẻ ${sku}.` });
    });
  };

  return (
    <>
      <FormPage
        title="Thêm đồ lẻ"
        subtitle={
          rights.isManager
            ? 'Lưu nháp trước, hoặc chọn Đang bán để đăng ngay.'
            : 'Bản nháp chờ quản trị viên duyệt giá và đăng bán.'
        }
        contentClassName="space-y-4"
        isSubmitting={isBusy}
        footerActions={
          <>
            <Button asChild variant="ghost">
              <Link to="/parts">Thoát</Link>
            </Button>
            <Button type="submit" isLoading={isBusy}>
              {draft.status === 'selling' ? 'Tạo và đăng bán' : 'Tạo đồ lẻ'}
            </Button>
          </>
        }
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset ref={fields} disabled={isBusy} className="flex min-w-0 flex-col gap-4">
          <PartFields
            draft={draft}
            errors={isChecked ? errors : {}}
            categories={categories}
            conditions={conditions}
            rights={rights}
            savedStatus={null}
            pictures={
              <PicturesField
                pictures={pictures}
                onChange={setPictures}
                error={isChecked ? errors.picture : undefined}
              />
            }
            onChange={(change) => {
              setDraft((current) => ({ ...current, ...change }));
            }}
          />
        </fieldset>
        {problem ? <Alert>{problem}</Alert> : null}
      </FormPage>
      {question}
    </>
  );
};
