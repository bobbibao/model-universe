import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { z } from 'zod';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { rememberApplication } from '#platform/context/acting-application.js';
import type { IApplicationAtWork } from '../../connections/index.js';
import { ApplicationChangeModel, type IOutcome } from '../models/application-change.model.js';
import { areaToolOf } from '../policies/area.policy.js';
import type { IChangeRule } from '../policies/change-rule.js';
import { changeRuleOf, isDoneAtOnce, needsCode } from '../policies/change-rules.policy.js';
import { askedFacts, type IFact, knownFacts } from '../policies/change-summary.policy.js';
import { assertBody, type OperationInput } from '../policies/operation-input.policy.js';
import { type IOperation, OperationCatalogue } from './operation.catalogue.js';
import { OperationRunner } from './operation.runner.js';
import { PictureReader } from './picture.reader.js';
import { StateReader } from './state.reader.js';

const MINUTE_MS = 60_000;
/** Long enough to find the phone with the codes, too short to forget what it was about. */
const CONFIRM_WITHIN_MS = 10 * MINUTE_MS;
/** For what was started: an application that lost the answer asks again. */
const inOneDay = (): Date => new Date(Date.now() + 24 * 60 * MINUTE_MS);

const linksSchema = z.array(z.url({ protocol: /^https$/ })).min(1);

interface IChangeSummary {
  readonly sentence: string;
  /** What the application asked for. */
  readonly asked: readonly IFact[];
  /** How things are now, as the shop knows them. */
  readonly now: readonly IFact[];
}

export interface IPreparedChange extends IChangeSummary {
  readonly id: string;
  /** The tool that does it. */
  readonly confirmWith: string;
  readonly isCodeRequired: boolean;
  readonly expiresAt: Date;
}

/** Some routes want a key in the body. It is not for people, and the change has one. */
const withKey = ({ body }: IOperation, input: OperationInput, id: string): OperationInput => {
  const { requestKey } = (body?.properties ?? {}) as { readonly requestKey?: object };
  return requestKey ? { ...input, requestKey: id } : input;
};

const summaryOf = ({ sentence }: IChangeRule, input: OperationInput, shown: readonly unknown[]): IChangeSummary => ({
  sentence,
  asked: askedFacts(input),
  now: shown.flatMap(knownFacts),
});

/** Runs what applications ask for: everyday work at once, everything else only after a person confirmed it. */
@Injectable()
export class ApplicationChangesService {
  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
    private readonly states: StateReader,
    private readonly pictures: PictureReader,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The same key again gets the same answer, and nothing happens a second time. */
  async doAtOnce(id: string, input: OperationInput, requestKey: string, by: IApplicationAtWork): Promise<IOutcome> {
    const operation = this.changeOf(id, by);
    if (!isDoneAtOnce(id))
      throw new InvalidRequestError(`${id} needs a confirmation. Use prepare_change.`);
    await this.runner.assertAllowed(operation, by);
    const { connectionId, userId } = by;
    const [change, isNew] = await ApplicationChangeModel.findOrCreate({
      where: { connectionId, requestKey },
      defaults: {
        ...{ id: randomUUID(), connectionId, requestKey, userId, operation: id, input, isCodeRequired: false },
        ...{ startedAt: new Date(), expiresAt: inOneDay() },
      },
    });
    if (isNew) return this.run(change, by);
    if (change.operation !== id || !isDeepStrictEqual(change.input, input))
      throw new ConflictError('This idempotencyKey was used for something else. Take a new one.', {
        reason: 'KEY_REUSED',
      });
    return this.known(change);
  }

  /** Changes nothing. What comes back is for the person. */
  async prepare(operationId: string, input: OperationInput, by: IApplicationAtWork): Promise<IPreparedChange> {
    const operation = this.changeOf(operationId, by);
    const rule = this.ruleOf(operation, by);
    await this.runner.assertAllowed(operation, by);
    const id = randomUUID();
    assertBody(operation, withKey(operation, input, id));
    const { shown, digest: stateDigest } = await this.states.read(rule, operation, input, by);
    const { connectionId, userId } = by;
    const change = await ApplicationChangeModel.create({
      ...{ id, connectionId, userId, operation: operationId, input, stateDigest },
      ...{ isCodeRequired: needsCode(rule, input), expiresAt: new Date(Date.now() + CONFIRM_WITHIN_MS) },
    });
    return {
      ...{ id, isCodeRequired: change.isCodeRequired, expiresAt: change.expiresAt },
      confirmWith: areaToolOf(by.audience, operation.area, 'confirm'),
      ...summaryOf(rule, input, shown),
    };
  }

  /** What a prepared change is about. */
  async operationOf(id: string, by: IApplicationAtWork): Promise<IOperation> {
    const { operation } = await this.find(id, { connectionId: by.connectionId });
    return this.changeOf(operation, by);
  }

  /** `null` when a person has to enter a code first. */
  async confirm(id: string, by: IApplicationAtWork): Promise<IOutcome | null> {
    const change = await this.find(id, { connectionId: by.connectionId });
    // Somebody may have blocked this since, and then it may not hear what came of it either.
    await this.runner.assertAllowed(this.changeOf(change.operation, by), by);
    if (change.outcome || change.startedAt) return this.known(change);
    if (change.isCodeRequired) return null;
    return this.claimAndRun(change, by);
  }

  /** For the page where a person enters the code. */
  async summarize(change: ApplicationChangeModel, by: IApplicationAtWork): Promise<IChangeSummary> {
    const operation = this.changeOf(change.operation, by);
    const rule = this.ruleOf(operation, by);
    // They see what they see on the admin site, whatever the application may see.
    const { shown } = await this.states.read(rule, operation, change.input, by, { isForPerson: true });
    return summaryOf(rule, change.input, shown);
  }

  async find(
    id: string,
    whose: { readonly connectionId: number } | { readonly userId: number },
  ): Promise<ApplicationChangeModel> {
    const change = await ApplicationChangeModel.findOne({
      where: { id, ...whose, expiresAt: { [Op.gt]: new Date() } },
    });
    if (!change)
      throw new NotFoundError('This confirmation is over. Prepare the change again.', { reason: 'CHANGE_ENDED' });
    return change;
  }

  /** `hasStepUp`: the person just proved who they are, for this one change. */
  async claimAndRun(
    change: ApplicationChangeModel,
    by: IApplicationAtWork,
    { hasStepUp = false }: { readonly hasStepUp?: boolean } = {},
  ): Promise<IOutcome> {
    const operation = this.changeOf(change.operation, by);
    const { digest } = await this.states.read(this.ruleOf(operation, by), operation, change.input, by);
    if (digest !== change.stateDigest) {
      await change.destroy();
      throw new ConflictError('Something changed since. Prepare the change again and look at the new numbers.', {
        reason: 'STATE_CHANGED',
      });
    }
    // Whoever comes second finds it started.
    const [count] = await ApplicationChangeModel.update(
      { startedAt: new Date(), expiresAt: inOneDay() },
      { where: { id: change.id, startedAt: null } },
    );
    if (count === 0) return this.known(await this.find(change.id, { connectionId: by.connectionId }));
    return this.run(change, by, hasStepUp);
  }

  async refuse(change: ApplicationChangeModel): Promise<void> {
    if (change.startedAt) throw new ConflictError('This was done already.', { reason: 'CHANGE_DONE' });
    await change.destroy();
  }

  async removeEnded(): Promise<void> {
    await ApplicationChangeModel.destroy({ where: { expiresAt: { [Op.lte]: new Date() } } });
  }

  private async run(change: ApplicationChangeModel, by: IApplicationAtWork, hasStepUp = false): Promise<IOutcome> {
    const operation = this.changeOf(change.operation, by);
    const { id, input } = change;
    const given = operation.files === null ? withKey(operation, input, id) : {};
    try {
      const answered = await this.runner.run(operation, given, by, {
        ...{ key: id, hasStepUp },
        files: operation.files === null ? [] : await this.fetch(input.links, operation.maxFiles),
        fields: input,
      });
      if (!('refusal' in answered)) {
        const outcome = { isDone: true, answer: 'link' in answered ? { link: answered.link } : answered.answer };
        await change.update({ outcome });
        await this.record(change, by);
        return outcome;
      }
      // After a failure nobody knows what was done, so the same one is not tried again.
      if (answered.refusal.code !== 'internal') await change.destroy();
      return { isDone: false, answer: answered.refusal };
    } catch (error) {
      // Refused before anything was sent, so its key and its code stand for nothing. After a timeout nobody knows.
      if (error instanceof DomainError) await change.destroy();
      throw error;
    }
  }

  private fetch(links: unknown, maxFiles: number): Promise<File[]> {
    const addresses = linksSchema.max(maxFiles).safeParse(links);
    if (!addresses.success)
      throw new InvalidRequestError(`Give 1 to ${maxFiles} https addresses of pictures as "links".`);
    return Promise.all(
      addresses.data.map(async (address) => new File([new Uint8Array(await this.pictures.read(address))], 'picture')),
    );
  }

  /** One line for the owner, beside what the module itself records. */
  private async record({ id, operation, isCodeRequired: hasCode }: ApplicationChangeModel, by: IApplicationAtWork) {
    const { connectionId, application: name, audience, userId } = by;
    rememberApplication({ name, connectionId });
    await this.unitOfWork.run((transaction) =>
      this.auditLog.record(
        {
          ...{ actorUserId: userId, action: audience === 'admin' ? 'adminMcp.run' : 'accountMcp.run' },
          ...{ entityType: 'operation', entityId: operation },
          details: {
            changeId: id,
            what: changeRuleOf(operation)?.sentence ?? this.changeOf(operation, by).summary,
            hasCode,
          },
        },
        transaction,
      ),
    );
  }

  private known({ outcome }: ApplicationChangeModel): IOutcome {
    if (outcome) return outcome;
    throw new ConflictError(
      'This is still being done, or its answer got lost. Read the shop to see what became of it.',
      {
        reason: 'CHANGE_RUNNING',
      },
    );
  }

  private changeOf(id: string, { audience }: IApplicationAtWork): IOperation {
    const operation = this.catalogue.get(id, audience);
    if (operation.method === 'get')
      throw new InvalidRequestError(`${id} only reads. Use ${areaToolOf(audience, operation.area, 'read')}.`);
    return operation;
  }

  private ruleOf({ id, area }: IOperation, { audience }: IApplicationAtWork): IChangeRule {
    const rule = changeRuleOf(id);
    if (!rule)
      throw new InvalidRequestError(`${id} needs no confirmation. Use ${areaToolOf(audience, area, 'change')}.`);
    return rule;
  }
}
