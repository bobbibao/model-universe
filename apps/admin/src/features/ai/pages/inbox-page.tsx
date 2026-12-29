import type { LoaderFunctionArgs } from 'react-router';
import { Link, useLoaderData } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { countOpenProposals, PROPOSALS_PATH } from '../../connections/utils/application-proposal';
import { ProposalList, proposalLoader } from '../components/proposal-list';

const loadList = proposalLoader('reviewing');
export const loader = async (args: LoaderFunctionArgs) => {
  const [list, ofApplications] = await Promise.all([loadList(args), countOpenProposals()]);
  return { ...list, ofApplications };
};

export const Page = () => {
  const { ofApplications } = useLoaderData<typeof loader>();
  const notice =
    ofApplications > 0 ? (
      <Alert tone="info">
        <Link to={PROPOSALS_PATH} className="font-medium underline">
          {ofApplications} đề xuất giá hoặc tồn kho từ Claude, ChatGPT đang chờ duyệt
        </Link>
      </Alert>
    ) : undefined;
  return <ProposalList title="Hộp phê duyệt" usual="reviewing" notice={notice} />;
};
