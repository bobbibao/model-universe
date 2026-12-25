import { ProposalList, proposalLoader } from '../components/proposal-list';

export const loader = proposalLoader('all');

export const Page = () => <ProposalList title="Hoạt động của Agent" usual="all" />;
