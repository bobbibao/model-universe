import type { operations } from '@mu/api-client';
import { Badge, FormPageSection, Skeleton, Switch } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';

type Reflex =
  operations['AdminAssistantController_listReflexes_v1']['responses'][200]['content']['application/json'][number];

const stateOf = ({ ownerOff, status }: Reflex) => {
  if (ownerOff) return { label: 'Bạn đã tắt', tone: 'neutral' } as const;
  if (status === 'on') return { label: 'Đang trả lời khách', tone: 'success' } as const;
  if (status === 'shadow') return { label: 'Đang thử ngầm', tone: 'info' } as const;
  return { label: 'Tự ngừng vì hay sai', tone: 'warning' } as const;
};
const numbersOf = ({ isTaught, status, hits, unhelped, matches, misses }: Reflex): string =>
  status === 'on' || isTaught
    ? `Đã trả lời ${hits} lần, ${unhelped} lần khách chưa hài lòng`
    : `Khớp với mô hình ${matches}/${matches + misses} lần thử`;

/** What the assistant answers without a model. The agent keeps it, so the page works without the list. */
export const ReflexList = () => {
  const { write, isBusy, problem } = useWrite();
  const [reflexes, setReflexes] = useState<readonly Reflex[]>();
  const [loadProblem, setLoadProblem] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isGone = false;
    shopApi
      .GET('/api/v1/admin/agent/assistant/reflexes')
      .then(bodyOf)
      .then(
        (found) => {
          if (!isGone) setReflexes(found);
        },
        (error: unknown) => {
          if (!isGone) setLoadProblem(problemMessage(error));
        },
      );
    return () => {
      isGone = true;
    };
  }, [attempt]);

  const retry = (): void => {
    setLoadProblem(undefined);
    setAttempt((count) => count + 1);
  };

  const change = async (reflexId: string, isOn: boolean): Promise<void> => {
    await write(async () => {
      const params = { path: { reflexId } };
      const changed = bodyOf(
        await shopApi.PUT('/api/v1/admin/agent/assistant/reflexes/{reflexId}', { params, body: { isOn } }),
      );
      setReflexes((current) => current?.map((reflex) => (reflex.id === reflexId ? changed : reflex)));
    });
  };

  return (
    <FormPageSection
      title="Những câu trả lời ngay"
      description="Câu soạn sẵn nói các quy định của cửa hàng, số liệu luôn lấy mới. Câu tự học được thử ngầm trước, rồi tự bật khi đủ đúng; bạn bật lại thì nó thử ngầm từ đầu."
    >
      {loadProblem ? <LoadProblem onRetry={retry}>{loadProblem}</LoadProblem> : null}
      {problem ? <Alert>{problem}</Alert> : null}
      {!reflexes && !loadProblem ? <Skeleton className="h-24" /> : null}
      {reflexes?.length === 0 ? (
        <p className="text-sm">Trợ lý chưa có câu trả lời ngay nào. Các câu soạn sẵn và câu tự học sẽ hiện tại đây.</p>
      ) : null}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {reflexes?.map((reflex) => {
          const { id, template, examples } = reflex;
          const { label, tone } = stateOf(reflex);
          return (
            <li key={id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap gap-2">
                  <Badge tone={tone}>{label}</Badge>
                  <Badge tone="neutral">{reflex.isTaught ? 'Soạn sẵn' : 'Tự học'}</Badge>
                </span>
                <Switch
                  aria-label={`Dùng câu: ${examples[0] ?? template}`}
                  checked={!reflex.ownerOff}
                  disabled={isBusy}
                  onCheckedChange={(isOn) => void change(id, isOn)}
                />
              </div>
              <p className="wrap-anywhere">
                <span className="text-muted dark:text-bodydark">Khách hỏi:</span> {examples.join(' · ')}
              </p>
              <p className="wrap-anywhere">
                <span className="text-muted dark:text-bodydark">Trả lời:</span> {template}
              </p>
              <p className="text-xs text-muted dark:text-bodydark">{numbersOf(reflex)}</p>
            </li>
          );
        })}
      </ul>
    </FormPageSection>
  );
};
