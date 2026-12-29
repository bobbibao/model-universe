import type { operations } from '@mu/api-client';
import { Button, DetailPage, formatDateTime, FormPageSection } from '@mu/ui';
import { type SubmitEvent, useState } from 'react';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { ApiProblem } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';

const PATH = '/api/v1/admin/connections/changes/{changeId}';

type Change = operations['AdminApplicationChangeController_get_v1']['responses'][200]['content']['application/json'];

export const loader = async ({ params: { changeId = '' } }: LoaderFunctionArgs) => {
  try {
    return { changeId, change: bodyOf(await shopApi.GET(PATH, { params: { path: { changeId } } })) };
  } catch (error) {
    // Of somebody else, over, or an id nobody gave out.
    if (error instanceof ApiProblem && [400, 403, 404].includes(error.status)) return { changeId, change: undefined };
    throw error;
  }
};

const Facts = ({ title, facts }: { readonly title: string; readonly facts: Change['asked'] }) =>
  facts.length === 0 ? null : (
    <section>
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {facts.map(({ label, value }, index) => (
          <div key={`${label} ${index}`} className="contents">
            <dt className="text-muted dark:text-bodydark">{label}</dt>
            <dd className="mb-1 font-medium break-words whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

const ConfirmForm = ({ changeId, change }: { readonly changeId: string; readonly change: Change }) => {
  const { application, sentence, asked, now, expiresAt } = change;
  const { write, isBusy, problem } = useWrite();
  const [code, setCode] = useState('');
  const [answer, setAnswer] = useState(change.isDone ? 'done' : undefined);
  const params = { path: { changeId } };

  const approve = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    const { isDone } = await write(async () => {
      assertDone(await shopApi.POST(`${PATH}/approve`, { params, body: { code: code.trim() } }));
    });
    if (isDone) setAnswer('done');
    // Each code works once.
    else setCode('');
  };
  const refuse = async (): Promise<void> => {
    const { isDone } = await write(async () => {
      assertDone(await shopApi.POST(`${PATH}/refuse`, { params }));
    });
    if (isDone) setAnswer('refused');
  };

  if (answer !== undefined)
    return (
      <p role="status" className="text-sm">
        {answer === 'done' ? `Đã làm xong: ${sentence}.` : 'Đã từ chối, không có gì thay đổi.'} Bạn có thể đóng trang
        này và quay lại {application}.
      </p>
    );
  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={(event) => void approve(event)}>
      <p className="font-medium">{sentence}</p>
      <Facts title={`${application} yêu cầu`} facts={asked} />
      <Facts title="Hiện nay" facts={now} />
      <TextField
        label="Mã 6 số trong ứng dụng xác thực"
        hint={`Có hiệu lực tới ${formatDateTime(expiresAt)}.`}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={32}
        isRequired
        value={code}
        onValueChange={setCode}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" isLoading={isBusy} disabled={code.trim().length < 6}>
          Xác nhận
        </Button>
        <Button variant="secondary" disabled={isBusy} onClick={() => void refuse()}>
          Từ chối
        </Button>
      </div>
    </form>
  );
};

/** Where an application sends a person before the shop pays or commits a budget. */
export const Page = () => {
  const { changeId, change } = useLoaderData<typeof loader>();
  return (
    <DetailPage
      title={change ? `${change.application} cần bạn xác nhận` : 'Yêu cầu xác nhận đã hết hạn'}
      contentClassName="max-w-xl"
    >
      <FormPageSection title={change ? 'Đọc kỹ trước khi xác nhận' : 'Yêu cầu lại từ ứng dụng'}>
        {change ? (
          <ConfirmForm key={changeId} changeId={changeId} change={change} />
        ) : (
          <p className="text-sm">
            Yêu cầu có hiệu lực 10 phút, và chỉ người đã cho phép ứng dụng mới xác nhận được. Hãy bảo ứng dụng chuẩn bị
            lại.
          </p>
        )}
      </FormPageSection>
    </DetailPage>
  );
};
