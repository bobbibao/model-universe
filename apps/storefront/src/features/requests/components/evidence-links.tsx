import { Icon } from '@mu/ui';
import { evidencePath } from '../evidence';

export interface IEvidenceLinksProps {
  readonly files: readonly { readonly id: number; readonly originalName: string }[];
}

/** The files of a request; only its customer and the shop can open them. */
export const EvidenceLinks = ({ files }: IEvidenceLinksProps) =>
  files.length === 0 ? null : (
    <ul className="flex flex-wrap gap-2">
      {files.map(({ id, originalName }) => (
        <li key={id} className="max-w-full">
          <a
            href={evidencePath(id)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control border border-ivory-line px-3 text-sm text-ink hover:border-brand"
          >
            <span className="min-w-0 truncate">{originalName}</span>
            <Icon name="external-link" size={14} />
          </a>
        </li>
      ))}
    </ul>
  );
