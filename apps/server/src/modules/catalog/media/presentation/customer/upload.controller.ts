import { Body, Controller, Get, Header, Param, Post, Redirect } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CompleteUploadCommand } from '../../application/commands/complete-upload/complete-upload.command.js';
import {
  type IStartedUpload,
  StartUploadCommand,
} from '../../application/commands/start-upload/start-upload.command.js';
import { GetFileLinkQuery } from '../../application/queries/get-file-link/get-file-link.query.js';
import type { IPrivateFile } from '../../domain/private-file.js';
import {
  type CompleteUploadDto,
  completeUploadSchema,
  privateFileResponseSchema,
  startedUploadResponseSchema,
  type StartUploadDto,
  startUploadSchema,
  uploadIdSchema,
} from '../dto/upload.dto.js';

const person = ({ userId, role }: IActor) => ({ userId, isAdmin: role === 'ADMIN' });

/** Private files: start, send the file to the storage, complete. */
@ApiTags('media')
@Controller({ version: '1' })
@SignedIn()
export class UploadController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post('uploads')
  @ApiOperation({ summary: 'Where to send a private file of this type and size; the address works for five minutes' })
  @ApiCreatedResponse({ standardSchema: startedUploadResponseSchema })
  start(
    @Body({ schema: startUploadSchema }) { purpose, mimeType, sizeBytes }: StartUploadDto,
    @CurrentActor() actor: IActor,
  ): Promise<IStartedUpload> {
    return this.commandBus.execute(new StartUploadCommand(person(actor), purpose, { mimeType, sizeBytes }));
  }

  @Post('uploads/:uploadId/complete')
  @ApiOperation({ summary: 'Check the content that was sent and keep it; the same upload is always the same file' })
  @ApiCreatedResponse({ standardSchema: privateFileResponseSchema })
  complete(
    @Param('uploadId', { schema: uploadIdSchema }) uploadId: string,
    @Body({ schema: completeUploadSchema }) { purpose, originalName }: CompleteUploadDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPrivateFile> {
    return this.commandBus.execute(new CompleteUploadCommand(person(actor), uploadId, purpose, originalName));
  }

  @Get('files/:fileId')
  @Redirect()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Read a private file: sends the browser to an address that works for a minute' })
  @ApiFoundResponse()
  async read(
    @Param('fileId', { schema: idSchema }) fileId: number,
    @CurrentActor() actor: IActor,
  ): Promise<{ readonly url: string }> {
    return { url: await this.queryBus.execute(new GetFileLinkQuery(fileId, person(actor))) };
  }
}
