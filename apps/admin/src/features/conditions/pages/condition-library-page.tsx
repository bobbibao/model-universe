import { Button, ConfirmDialog, EmptyState, ListPage, SearchBox, Switch, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { useLoaderData, useRevalidator } from 'react-router';
import { useWrite } from '../../../hooks/use-write';
import { focusHeading } from '../../../lib/focus/focus-management';
import { ConditionForm } from '../components/condition-form';
import { type ConditionNode, loadConditionNodes, pathLabel, searchRows, treeRows } from '../utils/condition-tree';
import { addCondition, changeCondition, type ConditionDraft, removeCondition } from '../utils/condition-writes';
import { TreeLine } from '../components/tree-line';
import { useOpenBranches } from '../hooks/use-open-branches';

const SORT_ORDER_STEP = 10;

const draftOf = ({
  parentId,
  nameVi,
  nameEn,
  description,
  selectable,
  selectionMode,
  itemTypes,
  sortOrder,
  isActive,
}: ConditionNode): ConditionDraft => ({
  parentId,
  nameVi,
  nameEn,
  description,
  selectable,
  selectionMode,
  itemTypes,
  sortOrder,
  isActive,
});

const newDraft = (parentId: number | null, nodes: readonly ConditionNode[]): ConditionDraft => ({
  parentId,
  nameVi: '',
  nameEn: '',
  description: null,
  selectable: true,
  selectionMode: 'multiple',
  itemTypes: ['preowned'],
  sortOrder: nodes.length * SORT_ORDER_STEP,
  isActive: true,
});

type Question = 'save' | 'remove';

export { loadConditionNodes as loader };

/** The conditions a product, a buyback, a trade and a pawn choose from. */
export const Page = () => {
  const nodes = useLoaderData<typeof loadConditionNodes>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { openIds, toggle } = useOpenBranches();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const pageContainer = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [hasRetired, setHasRetired] = useState(false);
  const [nodeId, setNodeId] = useState<number>();
  const [editKey, setEditKey] = useState(0);
  const [draft, setDraft] = useState<ConditionDraft>(() => newDraft(null, nodes));
  const [question, setQuestion] = useState<Question>();

  const node = nodes.find(({ id }) => id === nodeId);
  const shown = nodes.filter(({ isActive }) => hasRetired || isActive);
  const isSearching = text.trim() !== '';
  const rows = isSearching ? searchRows(shown, text) : treeRows(shown, openIds);

  const edit = (next: ConditionNode | undefined, nextDraft: ConditionDraft): void => {
    setNodeId(next?.id);
    setDraft(nextDraft);
    setEditKey((key) => key + 1);
    clearProblem();
  };

  const save = async (isImpactConfirmed: boolean): Promise<void> => {
    const { isDone, reason } = await write(async () => {
      if (node) {
        await changeCondition(node.id, {
          ...draft,
          expectedVersion: node.version,
          confirmImpact: isImpactConfirmed,
        });
      } else setNodeId(await addCondition(draft, headersFor(draft)));
      await revalidate();
    });
    if (reason === 'CONDITION_IMPACT_CONFIRMATION') setQuestion('save');
    if (isDone) notify({ tone: 'success', title: `Đã lưu ${draft.nameVi}.` });
  };

  const remove = async (removed: ConditionNode): Promise<void> => {
    const { isDone } = await write(async () => {
      await removeCondition(removed);
      await revalidate();
    });
    if (!isDone) return;
    edit(undefined, newDraft(null, nodes));
    focusHeading(pageContainer);
    notify({ tone: 'success', title: `Đã xóa ${removed.nameVi}.` });
  };

  return (
    <ListPage
      ref={pageContainer}
      title="Tình trạng sản phẩm"
      subtitle="Dùng chung cho sản phẩm, thu mua, đổi hàng và cầm cố."
      actions={
        <Button
          onClick={() => {
            edit(undefined, newDraft(null, nodes));
          }}
        >
          Thêm nhánh gốc
        </Button>
      }
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section
          aria-label="Thư viện tình trạng"
          className="flex flex-col gap-3 rounded-card border border-ivory-line bg-surface p-4 shadow-mu-sm dark:border-strokedark dark:bg-boxdark"
        >
          <SearchBox
            value={text}
            onValueChange={setText}
            placeholder="Tìm nhánh tình trạng…"
            aria-label="Tìm tình trạng"
          />
          <Switch label="Hiện nhánh ngừng dùng" checked={hasRetired} onCheckedChange={setHasRetired} />
          {rows.length > 0 ? (
            <ul className="max-h-[68vh] overflow-y-auto">
              {rows.map((row) => (
                <TreeLine
                  key={row.node.id}
                  {...row}
                  isOpen={openIds.has(row.node.id)}
                  isMarked={row.node.id === nodeId}
                  onToggle={() => {
                    toggle(row.node.id);
                  }}
                >
                  <button
                    type="button"
                    aria-current={row.node.id === nodeId ? 'true' : undefined}
                    onClick={() => {
                      edit(row.node, draftOf(row.node));
                    }}
                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-control text-left text-sm hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:text-brand-glow"
                  >
                    <span className={row.node.isActive ? '' : 'text-muted line-through'}>
                      {isSearching ? pathLabel(row.node.id, nodes) : row.node.nameVi}
                    </span>
                    {row.node.productCount > 0 ? (
                      <span className="text-xs text-muted tabular-nums">{row.node.productCount} sản phẩm</span>
                    ) : null}
                  </button>
                </TreeLine>
              ))}
            </ul>
          ) : (
            <EmptyState
              size="sm"
              tone="plain"
              title={isSearching ? 'Không tìm thấy tình trạng' : 'Chưa có tình trạng nào'}
              description={
                isSearching
                  ? 'Hãy thử từ khóa khác hoặc bật "Hiện nhánh ngừng dùng".'
                  : 'Bấm "Thêm nhánh gốc" để tạo nhánh tình trạng đầu tiên.'
              }
            />
          )}
        </section>
        <ConditionForm
          key={editKey}
          nodes={nodes}
          node={node}
          draft={draft}
          onDraftChange={setDraft}
          problem={question ? undefined : problem}
          isBusy={isBusy}
          onSave={() => void save(false)}
          onAddChild={() => {
            edit(undefined, newDraft(node?.id ?? null, nodes));
          }}
          onRemove={() => {
            setQuestion('remove');
          }}
        />
      </div>
      {node ? (
        <>
          <ConfirmDialog
            isOpen={question === 'save'}
            onOpenChange={() => {
              setQuestion(undefined);
            }}
            title="Xác nhận ảnh hưởng"
            description="Có sản phẩm đang dùng nhánh này hoặc nhánh con của nó. Lựa chọn của chúng được giữ nguyên; hồ sơ cũ giữ bản ghi tại thời điểm đó."
            confirmLabel="Lưu thay đổi"
            onConfirm={() => save(true)}
          />
          <ConfirmDialog
            isOpen={question === 'remove'}
            onOpenChange={() => {
              setQuestion(undefined);
            }}
            tone="danger"
            title={`Xóa ${node.nameVi}?`}
            description="Chỉ xóa được nhánh chưa có sản phẩm, lịch sử hoặc nhánh con. Nhánh đã dùng thì ngừng dùng để giữ lịch sử."
            confirmLabel="Xóa nhánh"
            onConfirm={() => remove(node)}
          />
        </>
      ) : null}
    </ListPage>
  );
};
