import { InvalidRequestError } from '#common/domain/errors.js';
import { missingContent } from '../ads/ad-content.js';
import { MAX_BUDGET_VND, MIN_DAILY_BUDGET_VND } from '../ads/budget.policy.js';
import { adPlatformOf, type IDraftContent, textsOf } from './marketing-draft.js';
import { MAX_SCHEDULE_MS, MIN_SCHEDULE_MS } from '../posts/marketing-post.js';

const refuse = (message: string): never => {
  throw new InvalidRequestError(message, { reason: 'DRAFT_INCOMPLETE' });
};

/** Everything a draft needs before anything is written or sent. */
export const assertPublishable = (content: IDraftContent, now: Date): void => {
  const { channel, mediaKeys, message, dailyBudgetVnd, durationDays } = content;
  const plannedAt = channel === 'facebook' ? content.scheduledAt : content.startsAt;
  if (plannedAt) {
    const delayMs = plannedAt.getTime() - now.getTime();
    if (delayMs < (channel === 'facebook' ? MIN_SCHEDULE_MS : 0) || delayMs > MAX_SCHEDULE_MS)
      refuse('Plan it for later, at most 30 days ahead; a post at least 10 minutes.');
  }
  const platform = adPlatformOf(content);
  if (!platform) {
    if (!message) refuse('A post needs a text.');
    return;
  }
  if (mediaKeys.length > 1) refuse('An ad uses one picture or video.');
  if (platform === 'tiktok' && mediaKeys.some((key) => !key.startsWith('asset:')))
    refuse('A TikTok ad needs a video somebody uploaded.');
  if (dailyBudgetVnd < MIN_DAILY_BUDGET_VND)
    refuse(`An ad needs a budget of at least ${MIN_DAILY_BUDGET_VND} VND a day.`);
  if (dailyBudgetVnd * durationDays > MAX_BUDGET_VND) refuse(`An ad may cost at most ${MAX_BUDGET_VND} VND in total.`);
  const missing = missingContent(platform, textsOf(content), mediaKeys.length > 0);
  if (missing) refuse(missing);
};
