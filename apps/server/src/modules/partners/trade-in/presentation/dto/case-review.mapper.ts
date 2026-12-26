import type { CaseReview } from '../../application/condition-cases/commands/decide-condition-case/decide-condition-case.command.js';
import type { ReviewConditionCaseDto } from './trade-in.dto.js';

/** The same decision for buyback and pawn. */
export const toCaseReview = (dto: ReviewConditionCaseDto): CaseReview => {
  if (dto.action !== 'approve') return { action: dto.action, note: dto.details };
  const { action, details: note, itemTypeKey, conditionNodeIds, modelFamilyId, baseProductId, salePriceVnd } = dto;
  return { action, note, itemTypeKey, conditionNodeIds, modelFamilyId, baseProductId, salePriceVnd };
};
