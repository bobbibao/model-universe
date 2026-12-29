import { Global, Module } from '@nestjs/common';
import { ActingFor } from '../auth/acting-for.js';
import { ApiDocument } from './api-document.js';

/** What a business module needs to use the routes of this server like a client; it is there in both processes. */
@Global()
@Module({ providers: [ActingFor, ApiDocument], exports: [ActingFor, ApiDocument] })
export class OwnApiModule {}
