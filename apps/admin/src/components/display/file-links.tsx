import { Icon } from '@mu/ui';

interface IFile {
  readonly id: number;
  readonly originalName: string;
  readonly mimeType?: string;
}

interface IFileLinksProps {
  readonly files: readonly IFile[];
  /** Said when there is none; without it nothing stands there. */
  readonly emptyText?: string;
  /** Says photo or video before each name, where both are asked for. */
  readonly hasKinds?: boolean;
  /** The name of the list, for screen readers. */
  readonly label?: string;
}

const isVideo = ({ mimeType }: IFile): boolean => mimeType?.startsWith('video/') ?? false;

/** The files a customer or the shop sent in, each to open beside the page. */
export const FileLinks = ({ files, emptyText, hasKinds = false, label }: IFileLinksProps) => {
  if (files.length === 0) return emptyText ? <p className="text-sm text-mist-muted">{emptyText}</p> : null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.id} className="max-w-full">
          <a
            href={`/api/v1/files/${file.id}`}
            target="_blank"
            rel="noreferrer"
            className="group/file inline-flex min-h-11 max-w-full items-center gap-2.5 rounded-full bg-mist-fill px-4 text-sm font-medium transition-colors duration-200 hover:bg-mist-deep"
          >
            <Icon name={isVideo(file) ? 'play' : 'camera'} size={16} className="shrink-0 text-mist-steel" />
            <span className="min-w-0 truncate">
              {hasKinds ? `${isVideo(file) ? 'Video' : 'Ảnh'}: ` : null}
              {file.originalName}
            </span>
            <Icon
              name="external-link"
              size={14}
              className="shrink-0 opacity-50 transition-opacity duration-200 group-hover/file:opacity-100"
            />
          </a>
        </li>
      ))}
    </ul>
  );
};
