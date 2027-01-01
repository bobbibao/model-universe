import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { NotificationsFacade } from '../../../../notifications/index.js';
import { toGranted } from '../../../domain/actions/planned-action.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../settings/agent-settings.repository.interface.js';
import {
  HIGH_RISK_APPROVAL_REPOSITORY,
  type IHighRiskApprovalRepository,
} from '../ports/high-risk-approval.repository.interface.js';
import type { ProposalOption } from '../thread-state.schema.js';

interface IHighRiskDecision {
  readonly userId: number;
  readonly hasStepUp: boolean;
  readonly threadId: string;
  readonly option: ProposalOption;
  readonly isEdited: boolean;
  /** The total the person typed. */
  readonly confirmedTotalVnd: number | null;
}

/** What costs a lot needs the password again, the total typed by hand and, when the owner wants it, a second admin. */
@Injectable()
export class HighRiskGate {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    @Inject(HIGH_RISK_APPROVAL_REPOSITORY) private readonly approvals: IHighRiskApprovalRepository,
    private readonly identity: IdentityFacade,
    private readonly notifications: NotificationsFacade,
  ) {}

  async assertApproved(decision: IHighRiskDecision): Promise<void> {
    const { userId, hasStepUp, threadId, option, isEdited, confirmedTotalVnd } = decision;
    // The total the person sees is the total that is signed.
    if (isEdited)
      throw new InvalidRequestError('A high-risk option cannot be edited. Answer the agent, and it proposes again.', {
        reason: 'HIGH_RISK_NOT_EDITABLE',
      });
    if (confirmedTotalVnd === null || confirmedTotalVnd !== option.total_vnd)
      throw new InvalidRequestError(
        `This option can cost ${option.total_vnd} VND, and that total has to be confirmed.`,
        {
          reason: 'TOTAL_NOT_CONFIRMED',
        },
      );
    // After the total: a connected application learns that this one needs it, and with it the person enters a code.
    if (!hasStepUp)
      throw new ForbiddenError('Enter the password again before you approve this.', { reason: 'STEP_UP_REQUIRED' });
    const { values } = await this.settings.readAll();
    if (!values['approvals.high.two_person']) return;
    const actionsHash = createHash('sha256')
      .update(JSON.stringify(option.actions.map(toGranted)))
      .digest('hex');
    const approval = { threadId, optionId: option.option_id, actionsHash };
    if (await this.approvals.isApprovedByAnother(approval, userId)) return;
    await this.approvals.add(approval, userId);
    throw new ConflictError('Your approval is kept. Another admin has to approve this too.', {
      reason: 'SECOND_ADMIN_REQUIRED',
    });
  }

  async tellAdmins({ userId, threadId, option }: IHighRiskDecision, jti: string): Promise<void> {
    const email = await this.identity.findEmail(userId);
    await this.unitOfWork.run((transaction) =>
      this.notifications.noticeAdmins(
        {
          subject: 'Một phương án rủi ro cao của Agent đã được duyệt',
          message:
            `Người duyệt: ${email ?? `#${userId}`}\nLuồng: ${threadId}\n` +
            `Phương án: ${option.option_id} (${option.strategy})\nTổng tiền: ${option.total_vnd ?? 0} VND`,
          severity: 'warning',
          dedupeKey: `approval:${jti}`,
          isAlwaysSent: true,
        },
        transaction,
      ),
    );
  }
}
