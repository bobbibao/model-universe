import { Button, FormField, FormPageSection, Input, Money, StatusBadge, useDebouncedValue } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { MoneyField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { problemMessage } from '../../../lib/api/api-problem';
import { useWrite } from '../../../hooks/use-write';
import { ConditionPicker } from '../../conditions/components/condition-picker';
import {
  type ConditionNode,
  ITEM_TYPE_LABELS,
  ITEM_TYPE_OPTIONS,
  type ItemType,
  loadConditionNodes,
} from '../../conditions/utils/condition-tree';
import type { ProductRow } from '../../products/utils/product';
import { ProductPicker } from '../../products/components/product-picker';
import {
  type BuybackConditionCase,
  type BuybackConditionCaseStatus,
  CONDITION_CASE_STATUS_LABELS,
  CONDITION_CASE_STATUS_LOOKS,
  type ModelFamily,
} from '../utils/buyback';
import { matchConditionCase, searchModelFamilies } from '../utils/buyback-writes';

interface IConditionCaseDecision {
  readonly action: 'approve' | 'request_evidence' | 'reject';
  readonly details: string;
  readonly modelFamilyId?: number;
  readonly itemTypeKey?: ItemType;
  readonly conditionNodeIds?: readonly number[];
  readonly baseProductId?: number;
  readonly salePriceVnd?: number;
}

interface IConditionCaseSectionProps {
  readonly conditionCase: BuybackConditionCase;
  readonly conditionCaseStatus: BuybackConditionCaseStatus | null;
  readonly reviewNote: string | null;
  readonly isEditable: boolean;
  readonly onDecide: (decision: IConditionCaseDecision) => Promise<void>;
}

const ModelFamilyPicker = ({
  selectedId,
  onPick,
}: {
  readonly selectedId: number | null;
  readonly onPick: (family: ModelFamily) => void;
}) => {
  const [text, setText] = useState('');
  const wanted = useDebouncedValue(text.trim());
  const [found, setFound] = useState<readonly ModelFamily[]>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (!wanted) return;
    let isCurrent = true;
    const run = async (): Promise<void> => {
      try {
        const rows = await searchModelFamilies(wanted);
        if (!isCurrent) return;
        setFound(rows);
        setProblem(undefined);
      } catch (error) {
        if (isCurrent) {
          setFound(undefined);
          setProblem(problemMessage(error));
        }
      }
    };
    void run();
    return () => {
      isCurrent = false;
    };
  }, [wanted]);

  return (
    <div className="flex flex-col gap-2">
      <FormField
        label="Mẫu trong danh mục"
        hint={
          selectedId !== null ? `Đang dùng mẫu #${selectedId}. Tìm để đổi mẫu nếu cần.` : 'Chọn mẫu trong danh mục.'
        }
        error={problem}
      >
        {(attrs) => (
          <Input
            {...attrs}
            type="search"
            autoComplete="off"
            placeholder="Tìm theo tên mẫu hoặc mã kit…"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setFound(undefined);
              setProblem(undefined);
            }}
          />
        )}
      </FormField>
      {text.trim() && found ? (
        <>
          <p role="status" className="sr-only">
            {found.length === 0 ? 'Không tìm thấy mẫu phù hợp.' : `Tìm thấy ${found.length} mẫu phù hợp.`}
          </p>
          <ul
            aria-label="Mẫu tìm thấy"
            className="max-h-60 overflow-y-auto rounded-control border border-ivory-line dark:border-strokedark"
          >
            {found.length === 0 ? (
              <li className="px-4 py-3 text-sm text-muted dark:text-bodydark">Không tìm thấy mẫu phù hợp.</li>
            ) : null}
            {found.map((family) => (
              <li key={family.id}>
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    setFound(undefined);
                    onPick(family);
                  }}
                  className="flex min-h-11 w-full cursor-pointer flex-col px-4 py-2 text-left text-sm hover:bg-fill dark:hover:bg-meta-4"
                >
                  <span className="font-medium">{family.name}</span>
                  <span className="text-xs text-muted dark:text-bodydark">
                    {family.brandName}
                    {family.modelCode ? ` · ${family.modelCode}` : ''}
                    {family.scale ? ` · ${family.scale}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
};

export const ConditionCaseSection = ({
  conditionCase,
  conditionCaseStatus,
  reviewNote,
  isEditable,
  onDecide,
}: IConditionCaseSectionProps) => {
  const [nodes, setNodes] = useState<readonly ConditionNode[]>([]);
  const [loadProblem, setLoadProblem] = useState<string>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [modelFamilyId, setModelFamilyId] = useState<number | null>(conditionCase.modelFamilyId);
  const [pickedFamily, setPickedFamily] = useState<ModelFamily | null>(null);
  const [itemTypeKey, setItemTypeKey] = useState<ItemType>(conditionCase.itemTypeKey);
  const [conditionNodeIds, setConditionNodeIds] = useState<readonly number[]>(conditionCase.conditionNodeIds);
  const [matched, setMatched] = useState<BuybackConditionCase | null>(null);
  const [isMatching, setIsMatching] = useState(false);
  const [matchProblem, setMatchProblem] = useState<string>();
  const [baseProduct, setBaseProduct] = useState<ProductRow | null>(null);
  const [salePriceVnd, setSalePriceVnd] = useState<number | null>(conditionCase.salePriceVnd);
  const [details, setDetails] = useState('');
  const [hasMissingDetails, setHasMissingDetails] = useState(false);
  const [pendingAction, setPendingAction] = useState<'approve' | 'request_evidence' | 'reject' | null>(null);
  const { write, isBusy, problem } = useWrite();

  useEffect(() => {
    if (!isEditable) return;
    let isCurrent = true;
    const load = async (): Promise<void> => {
      try {
        const list = await loadConditionNodes();
        if (isCurrent) setNodes(list);
      } catch (error) {
        if (isCurrent) setLoadProblem(problemMessage(error));
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [isEditable, loadAttempt]);

  const effectiveMatch = matched ?? conditionCase;
  const hasApprovedMatch = effectiveMatch.productId !== null && effectiveMatch.salePriceVnd !== null;

  const checkMatch = async (): Promise<void> => {
    if (modelFamilyId === null) {
      setMatchProblem('Hãy chọn mẫu trong danh mục trước khi đối chiếu.');
      return;
    }
    setIsMatching(true);
    setMatchProblem(undefined);
    try {
      const result = await matchConditionCase({
        modelFamilyId,
        itemTypeKey,
        conditionNodeIds: [...conditionNodeIds],
      });
      setMatched(result);
      if (result.salePriceVnd !== null) setSalePriceVnd(result.salePriceVnd);
    } catch (error) {
      setMatchProblem(problemMessage(error));
    } finally {
      setIsMatching(false);
    }
  };

  const submit = async (action: 'approve' | 'request_evidence' | 'reject'): Promise<void> => {
    const trimmed = details.trim();
    if (!trimmed) {
      setHasMissingDetails(true);
      return;
    }
    setHasMissingDetails(false);
    setPendingAction(action);
    try {
      const result = await write(async () => {
        if (action === 'approve') {
          await onDecide({
            action,
            details: trimmed,
            ...(modelFamilyId !== null && { modelFamilyId }),
            itemTypeKey,
            conditionNodeIds,
            ...(baseProduct && { baseProductId: baseProduct.id }),
            ...(!hasApprovedMatch && salePriceVnd !== null && salePriceVnd > 0 && { salePriceVnd }),
          });
        } else {
          await onDecide({ action, details: trimmed });
        }
      });
      if (result.isDone) {
        setDetails('');
        setMatched(null);
      }
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <FormPageSection
      title="Đối chiếu tình trạng & duyệt giá S"
      description={
        conditionCaseStatus ? CONDITION_CASE_STATUS_LABELS[conditionCaseStatus] : 'Tổ hợp tình trạng của yêu cầu'
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {conditionCaseStatus ? (
          <StatusBadge
            status={CONDITION_CASE_STATUS_LOOKS[conditionCaseStatus]}
            label={CONDITION_CASE_STATUS_LABELS[conditionCaseStatus]}
          />
        ) : null}
        <span className="text-sm text-muted dark:text-bodydark">
          Loại hàng: {ITEM_TYPE_LABELS[conditionCase.itemTypeKey]}
        </span>
        {conditionCase.productId !== null ? (
          <Link to={`/products/${conditionCase.productId}`} className="text-sm font-medium underline">
            Sản phẩm #{conditionCase.productId}
          </Link>
        ) : null}
        {conditionCase.salePriceVnd !== null ? (
          <span className="text-sm">
            Giá bán thực S: <Money amountVnd={conditionCase.salePriceVnd} size="sm" />
          </span>
        ) : null}
      </div>

      {conditionCase.labels.length > 0 ? (
        <p className="text-sm">
          <span className="font-medium">Tình trạng đã ghi nhận: </span>
          {conditionCase.labels.join(' · ')}
        </p>
      ) : null}
      {conditionCase.otherCondition ? (
        <p className="text-sm wrap-anywhere">
          <span className="font-medium">Mô tả tình trạng khác: </span>
          {conditionCase.otherCondition}
        </p>
      ) : null}
      {reviewNote ? <Alert tone="info">Ghi chú duyệt gần nhất: {reviewNote}</Alert> : null}

      {isEditable ? (
        <div className="flex flex-col gap-4 border-t border-ivory-line pt-4 dark:border-strokedark">
          {loadProblem ? (
            <LoadProblem
              onRetry={() => {
                setLoadProblem(undefined);
                setLoadAttempt((attempt) => attempt + 1);
              }}
            >
              {loadProblem}
            </LoadProblem>
          ) : null}
          {matchProblem ? <Alert>{matchProblem}</Alert> : null}
          {problem ? <Alert>{problem}</Alert> : null}

          <ModelFamilyPicker
            selectedId={modelFamilyId}
            onPick={(family) => {
              setModelFamilyId(family.id);
              setPickedFamily(family);
              setMatched(null);
            }}
          />
          {pickedFamily ? (
            <p className="text-sm font-medium">
              Đã chọn mẫu: {pickedFamily.name} ({pickedFamily.brandName})
            </p>
          ) : null}

          <SelectField
            label="Loại hàng"
            value={itemTypeKey}
            options={ITEM_TYPE_OPTIONS}
            onValueChange={(next) => {
              if (!next) return;
              setItemTypeKey(next);
              setConditionNodeIds([]);
              setMatched(null);
            }}
          />

          {nodes.length > 0 ? (
            <ConditionPicker
              nodes={nodes}
              itemType={itemTypeKey}
              chosenIds={conditionNodeIds}
              onChange={(next) => {
                setConditionNodeIds(next);
                setMatched(null);
              }}
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={isMatching}
              onClick={() => void checkMatch()}
            >
              Đối chiếu với danh mục
            </Button>
            {matched ? (
              <span className="text-sm text-muted dark:text-bodydark">
                {matched.productId !== null && matched.salePriceVnd !== null ? (
                  <>
                    Khớp sản phẩm #{matched.productId} · Giá S <Money amountVnd={matched.salePriceVnd} size="sm" />
                  </>
                ) : (
                  'Chưa có sản phẩm khớp tổ hợp này — nhập giá bán thực S để duyệt tổ hợp mới.'
                )}
              </span>
            ) : null}
          </div>

          {!hasApprovedMatch ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyField
                label="Giá bán thực S cho tổ hợp mới"
                hint="Chỉ nhập khi tổ hợp chưa có giá S trong danh mục."
                valueVnd={salePriceVnd}
                onValueVndChange={setSalePriceVnd}
              />
              <div className="flex flex-col gap-2">
                <ProductPicker label="Sản phẩm gốc để sao chép (tùy chọn)" onPick={setBaseProduct} />
                {baseProduct ? (
                  <p className="text-xs text-muted dark:text-bodydark">
                    Sản phẩm gốc: {baseProduct.name} ({baseProduct.sku})
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <TextAreaField
            label="Ghi chú duyệt tổ hợp"
            isRequired
            maxLength={2000}
            value={details}
            error={hasMissingDetails ? 'Hãy ghi rõ căn cứ duyệt, yêu cầu thêm ảnh hoặc lý do từ chối.' : undefined}
            onValueChange={(next) => {
              setDetails(next);
              if (hasMissingDetails && next.trim()) setHasMissingDetails(false);
            }}
          />

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              isLoading={isBusy && pendingAction === 'approve'}
              disabled={isBusy}
              onClick={() => void submit('approve')}
            >
              Duyệt tổ hợp & giá S
            </Button>
            <Button
              type="button"
              variant="secondary"
              isLoading={isBusy && pendingAction === 'request_evidence'}
              disabled={isBusy}
              onClick={() => void submit('request_evidence')}
            >
              Yêu cầu thêm ảnh cho tổ hợp
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isBusy && pendingAction === 'reject'}
              disabled={isBusy}
              onClick={() => void submit('reject')}
            >
              Từ chối tổ hợp
            </Button>
          </div>
        </div>
      ) : null}
    </FormPageSection>
  );
};
