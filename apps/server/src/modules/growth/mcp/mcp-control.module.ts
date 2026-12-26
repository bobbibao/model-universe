import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { McpSettingModel } from './models/mcp-setting.model.js';
import { McpSettingsService } from './services/mcp-settings.service.js';
import { McpToolDayModel } from './models/mcp-tool-day.model.js';
import { McpUsageService } from './services/mcp-usage.service.js';

/** What the owner allows and what was asked, for the endpoint and for the admin site. */
@Module({
  imports: [SequelizeModule.forFeature([McpSettingModel, McpToolDayModel])],
  providers: [McpSettingsService, McpUsageService],
  exports: [McpSettingsService, McpUsageService],
})
export class McpControlModule {}
