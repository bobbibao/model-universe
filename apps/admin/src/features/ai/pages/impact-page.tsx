import { DataTable, formatDateTime, type IDataTableColumn, ListPage } from '@mu/ui';
import { Link, useLoaderData } from 'react-router';
import { kindLabel, VERDICTS } from '../utils/agent-labels';
import { type IProposalValues, loadProposals, proposalPath } from '../utils/proposal';

interface IMeasured {
  readonly id: string;
  readonly title: string;
  readonly option: string;
  readonly measurement: NonNullable<IProposalValues['measurement']>;
}

export const loader = async (): Promise<readonly IMeasured[]> =>
  (await loadProposals('closed')).flatMap(({ id, title, kind, values: { measurement, options, decision } }) =>
    measurement
      ? [
          {
            id,
            title: title ?? kindLabel(kind),
            option: options?.find((option) => option.option_id === decision?.option_id)?.title ?? '—',
            measurement,
          },
        ]
      : [],
  );

const COLUMNS: readonly IDataTableColumn<IMeasured>[] = [
  {
    key: 'title',
    header: 'Vấn đề',
    isEssential: true,
    className: 'min-w-56',
    render: ({ id, title }) => (
      <Link to={proposalPath(id)} className="font-medium hover:underline">
        {title}
      </Link>
    ),
  },
  { key: 'option', header: 'Phương án', className: 'min-w-40' },
  { key: 'verdict', header: 'Đánh giá', render: ({ measurement }) => VERDICTS[measurement.verdict] },
  { key: 'summary', header: 'Thay đổi', className: 'min-w-56', render: ({ measurement }) => measurement.summary },
  {
    key: 'measuredAt',
    header: 'Đo lúc',
    className: 'whitespace-nowrap',
    render: ({ measurement }) => formatDateTime(measurement.measured_at),
  },
];

/** What came of the proposals, against the numbers from right before they were carried out. */
export const Page = () => (
  <ListPage title="Hiệu quả cải tiến">
    <DataTable
      columns={COLUMNS}
      data={useLoaderData<typeof loader>()}
      rowKey={({ id }) => id}
      isRowLink
      emptyText="Chưa có cải tiến nào được đo lường. Kết quả đo sau khi thực hiện các đề xuất đã duyệt sẽ hiện tại đây."
      labels={{ tableRegion: 'Các cải tiến đã đo lường', recordCount: (count) => `${count} cải tiến` }}
    />
  </ListPage>
);
