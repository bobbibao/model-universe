import type { RefObject } from 'react';
import { Alert } from '../../../components/feedback/alert';
import type { IPictures } from '../../products/utils/pictures';
import type { IPartDraft, PartErrors } from '../utils/part-draft';
import { type PartField, partFieldId, problemsOf } from '../utils/part-problems';

/** The file input of the photos is hidden behind its button. */
const FOCUSABLE = 'input:not([type="file"]), button, textarea, summary';

/** Leads to a field, wherever it is on the page. */
const goTo = (field: PartField): void => {
  const place = document.getElementById(partFieldId(field));
  const target = place?.matches(FOCUSABLE)
    ? place
    : (place?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? place?.querySelector<HTMLElement>(FOCUSABLE));
  (target ?? place)?.scrollIntoView({ block: 'center' });
  target?.focus({ preventScroll: true });
};

interface IFieldLinkProps {
  readonly field: PartField;
  readonly children: string;
}

const FieldLink = ({ field, children }: IFieldLinkProps) => (
  <button
    type="button"
    className="cursor-pointer rounded-sm py-1 text-left font-semibold underline underline-offset-2"
    onClick={() => {
      goTo(field);
    }}
  >
    {children}
  </button>
);

interface IPartProblemsProps {
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly errors: PartErrors;
  readonly draft: IPartDraft;
  readonly pictures: IPictures;
  /** Why the api refused it, when that is about no field. */
  readonly problem?: string | undefined;
}

/** Everything that stops the save, at the top of the form; each of them leads to its field. */
export const PartProblems = ({ ref, errors, draft, pictures, problem }: IPartProblemsProps) => {
  const { missing, wrong } = problemsOf(errors, draft, pictures);
  const hasFields = missing.length > 0 || wrong.length > 0;
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Lỗi cần sửa" className="scroll-mt-4 empty:hidden">
      {hasFields || problem ? (
        <Alert>
          {hasFields ? (
            <div className="flex flex-col gap-1">
              <p className="font-semibold">Chưa lưu được. Bấm vào từng mục để tới ô cần sửa.</p>
              {missing.length > 0 ? (
                <p>
                  Thiếu:{' '}
                  {missing.map(({ field, label }, index) => (
                    <span key={field}>
                      {index > 0 ? ', ' : ''}
                      <FieldLink field={field}>{label}</FieldLink>
                    </span>
                  ))}
                </p>
              ) : null}
              {wrong.length > 0 ? (
                <>
                  <p>Sai:</p>
                  <ul className="list-disc pl-5">
                    {wrong.map(({ field, label, message }) => (
                      <li key={field}>
                        <FieldLink field={field}>{label}</FieldLink>: {message}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          ) : (
            problem
          )}
        </Alert>
      ) : null}
    </div>
  );
};
