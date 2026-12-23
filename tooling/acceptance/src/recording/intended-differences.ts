interface IIntendedDifference {
  /** As the recording writes it: visitor, method and path. */
  readonly request: RegExp;
  /** The status today's shop answers with. */
  readonly today: number;
  /** The status the new server owes instead; what a success then holds is for the tests of its module to prove. */
  readonly newServer: number;
  readonly reason: string;
}

const STAFF_READS = 'The staff table of the shop (`src/shared/staff-access.ts`) lets employees read these.';

/** Every answer that is meant to differ from today's shop. Anything else that differs is a finding. */
export const INTENDED_DIFFERENCES: readonly IIntendedDifference[] = [
  {
    request:
      /^staff GET \/api\/admin\/(?:reservations(?:\/expired)?|product-conditions|product-condition-tree(?:\/review)?)$/,
    today: 403,
    newServer: 200,
    reason: STAFF_READS,
  },
  {
    request: /^staff GET \/api\/admin\/(?:reservations\/<id>|returns\/<id>\/resolution)$/,
    today: 403,
    newServer: 404,
    reason: `${STAFF_READS} The record asked for does not exist.`,
  },
  {
    request: /^(?:customer|stranger) POST \/api\/(?:orders|reservations)\/<id>\/refund-request$/,
    today: 403,
    newServer: 404,
    reason: 'The owner is checked before anything else, and someone else\'s record is always "not found".',
  },
];
