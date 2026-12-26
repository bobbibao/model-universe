import { ProposalList, proposalLoader } from '../components/proposal-list';

export const loader = proposalLoader('reviewing');

export const Page = () => <ProposalList title="Hộp phê duyệt" usual="reviewing" />;
