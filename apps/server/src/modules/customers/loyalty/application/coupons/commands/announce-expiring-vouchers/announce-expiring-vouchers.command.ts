import { Command } from '@nestjs/cqrs';

/** Tells members once 72 hours and once 24 hours before their own voucher ends. */
export class AnnounceExpiringVouchersCommand extends Command<void> {}
