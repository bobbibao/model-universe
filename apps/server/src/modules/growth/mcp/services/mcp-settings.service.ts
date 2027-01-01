import { Inject, Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { McpSettingModel } from '../models/mcp-setting.model.js';

/** Of one address in 15 minutes: the most it may ever be, and what it is until somebody lowers it. */
export const MAX_MESSAGES = 600;

export interface IMcpSettings {
  readonly isOn: boolean;
  readonly closedTools: readonly string[];
  readonly messageLimit: number;
  /** 0 until somebody changed something. */
  readonly version: number;
}

const UNTOUCHED: IMcpSettings = { isOn: true, closedTools: [], messageLimit: MAX_MESSAGES, version: 0 };
const ID = 1;
/** Every message asks; another process hears of a change this much later. */
const KEEP_MS = 5000;

@Injectable()
export class McpSettingsService {
  private kept: { readonly settings: Promise<IMcpSettings>; readonly until: number } | null = null;

  constructor(
    private readonly sequelize: Sequelize,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  /** Of a few seconds ago at most. */
  current(): Promise<IMcpSettings> {
    if (!this.kept || this.kept.until < Date.now()) {
      const settings = this.read();
      this.kept = { settings, until: Date.now() + KEEP_MS };
      settings.catch(() => {
        this.kept = null;
      });
    }
    return this.kept.settings;
  }

  async read(): Promise<IMcpSettings> {
    const row = await McpSettingModel.findByPk(ID);
    if (!row) return UNTOUCHED;
    const { isOn, closedTools, messageLimit, version } = row;
    return { isOn, closedTools, messageLimit, version };
  }

  /** `version` is the one the person saw. */
  async change({ version, ...wanted }: IMcpSettings, actorUserId: number): Promise<IMcpSettings> {
    const next = { ...wanted, version: version + 1 };
    await this.sequelize.transaction(async (transaction) => {
      await this.sequelize.query('LOCK TABLE mcp.mcp_setting IN SHARE ROW EXCLUSIVE MODE', { transaction });
      const row = await McpSettingModel.findByPk(ID, { transaction });
      if ((row?.version ?? 0) !== version)
        throw new ConflictError('Somebody changed these settings meanwhile.', { reason: 'SETTINGS_CHANGED' });
      await McpSettingModel.upsert({ id: ID, ...next }, { transaction });
      await this.auditLog.record(
        { actorUserId, action: 'mcp.change', entityType: 'mcp_setting', entityId: ID, details: next },
        transaction,
      );
    });
    this.kept = null;
    return next;
  }
}
