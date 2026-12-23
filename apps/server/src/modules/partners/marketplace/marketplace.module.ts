import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { PaymentsModule } from '../../sales/payments/index.js';
import { AcceptGuaranteeHandler } from './application/commands/accept-guarantee/accept-guarantee.handler.js';
import { ApplyAsPartnerHandler } from './application/commands/apply-as-partner/apply-as-partner.handler.js';
import { CancelGuaranteeHandler } from './application/commands/cancel-guarantee/cancel-guarantee.handler.js';
import { CloseOwnAccountHandler } from './application/commands/close-own-account/close-own-account.handler.js';
import { CreateListingHandler } from './application/commands/create-listing/create-listing.handler.js';
import { DecideBankChangeHandler } from './application/commands/decide-bank-change/decide-bank-change.handler.js';
import { DecidePartnerHandler } from './application/commands/decide-partner/decide-partner.handler.js';
import { EditListingHandler } from './application/commands/edit-listing/edit-listing.handler.js';
import { HideOwnListingHandler } from './application/commands/hide-own-listing/hide-own-listing.handler.js';
import { ModerateListingHandler } from './application/commands/moderate-listing/moderate-listing.handler.js';
import { RecordGuaranteeTransferHandler } from './application/commands/record-guarantee-transfer/record-guarantee-transfer.handler.js';
import { RequestBankChangeHandler } from './application/commands/request-bank-change/request-bank-change.handler.js';
import { ReviseApplicationHandler } from './application/commands/revise-application/revise-application.handler.js';
import { SubmitListingHandler } from './application/commands/submit-listing/submit-listing.handler.js';
import { UploadListingPhotosHandler } from './application/commands/upload-listing-photos/upload-listing-photos.handler.js';
import { EVIDENCE_STORE } from './application/ports/evidence.store.interface.js';
import { GUARANTEE_REPOSITORY } from './application/ports/guarantee.repository.interface.js';
import { LISTING_PHOTO_REPOSITORY } from './application/ports/listing-photo.repository.interface.js';
import { LISTING_REPOSITORY } from './application/ports/listing.repository.interface.js';
import { type IMarketplaceOptions, MARKETPLACE_OPTIONS } from './application/ports/marketplace-options.interface.js';
import { PARTNER_REPOSITORY } from './application/ports/partner.repository.interface.js';
import { PHOTO_STORAGE } from './application/ports/photo-storage.interface.js';
import { SHOP_RECORDS } from './application/ports/shop-records.interface.js';
import { GetGuaranteesHandler } from './application/queries/get-guarantees/get-guarantees.handler.js';
import { GetListingHandler } from './application/queries/get-listing/get-listing.handler.js';
import { GetPartnerHandler } from './application/queries/get-partner/get-partner.handler.js';
import { ListListingsHandler } from './application/queries/list-listings/list-listings.handler.js';
import { ListPartnersHandler } from './application/queries/list-partners/list-partners.handler.js';
import { ListingContentChecker } from './application/services/listing-content.checker.js';
import { ListingLocker } from './application/services/listing.locker.js';
import { ListingRecorder } from './application/services/listing.recorder.js';
import { PartnerChanger } from './application/services/partner.changer.js';
import { SellerObligations } from './application/services/seller-obligations.js';
import { DiskPhotoStorage } from './infrastructure/disk/disk-photo.storage.js';
import {
  type IPhotoStorageOptions,
  PHOTO_STORAGE_OPTIONS,
} from './infrastructure/disk/photo-storage-options.interface.js';
import { PartnerEventModel } from './infrastructure/persistence/partner-event.model.js';
import { PartnerGuaranteePaymentModel } from './infrastructure/persistence/partner-guarantee-payment.model.js';
import { PartnerGuaranteeModel } from './infrastructure/persistence/partner-guarantee.model.js';
import { PartnerListingEventModel } from './infrastructure/persistence/partner-listing-event.model.js';
import { PartnerListingModel } from './infrastructure/persistence/partner-listing.model.js';
import { PartnerMediaModel } from './infrastructure/persistence/partner-media.model.js';
import { PartnerProfileModel } from './infrastructure/persistence/partner-profile.model.js';
import { SequelizeEvidenceStore } from './infrastructure/persistence/sequelize-evidence.store.js';
import { SequelizeGuaranteeRepository } from './infrastructure/persistence/sequelize-guarantee.repository.js';
import { SequelizeListingPhotoRepository } from './infrastructure/persistence/sequelize-listing-photo.repository.js';
import { SequelizeListingRepository } from './infrastructure/persistence/sequelize-listing.repository.js';
import { SequelizePartnerRepository } from './infrastructure/persistence/sequelize-partner.repository.js';
import { SequelizeShopRecords } from './infrastructure/persistence/sequelize-shop.records.js';
import { AdminPartnerListingController } from './presentation/admin/admin-partner-listing.controller.js';
import { AdminPartnerController } from './presentation/admin/admin-partner.controller.js';
import { ListingGuaranteeController } from './presentation/customer/listing-guarantee.controller.js';
import { PartnerListingController } from './presentation/customer/partner-listing.controller.js';
import { PartnerController } from './presentation/customer/partner.controller.js';

@Module({
  imports: [
    CqrsModule,
    OrdersModule,
    PaymentsModule,
    SequelizeModule.forFeature([
      PartnerProfileModel,
      PartnerEventModel,
      PartnerListingModel,
      PartnerListingEventModel,
      PartnerMediaModel,
      PartnerGuaranteeModel,
      PartnerGuaranteePaymentModel,
    ]),
  ],
  controllers: [
    PartnerController,
    ListingGuaranteeController,
    PartnerListingController,
    AdminPartnerController,
    AdminPartnerListingController,
  ],
  providers: [
    { provide: PARTNER_REPOSITORY, useClass: SequelizePartnerRepository },
    { provide: LISTING_REPOSITORY, useClass: SequelizeListingRepository },
    { provide: LISTING_PHOTO_REPOSITORY, useClass: SequelizeListingPhotoRepository },
    { provide: GUARANTEE_REPOSITORY, useClass: SequelizeGuaranteeRepository },
    { provide: EVIDENCE_STORE, useClass: SequelizeEvidenceStore },
    { provide: SHOP_RECORDS, useClass: SequelizeShopRecords },
    { provide: PHOTO_STORAGE, useClass: DiskPhotoStorage },
    {
      provide: PHOTO_STORAGE_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IPhotoStorageOptions => ({
        uploadFolder: config.get('UPLOAD_DIR', { infer: true }),
      }),
    },
    {
      provide: MARKETPLACE_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IMarketplaceOptions => {
        const bankName = config.get('SHOP_BANK_NAME', { infer: true });
        const accountNumber = config.get('SHOP_BANK_ACCOUNT', { infer: true });
        const accountHolder = config.get('SHOP_BANK_HOLDER', { infer: true });
        if (!bankName || !accountNumber || !accountHolder) return { receivingAccount: null };
        // Development fills in a made-up account marked "demo"; nobody may be told to pay there.
        const isMadeUp = /demo/i.test(`${bankName} ${accountHolder}`);
        return { receivingAccount: isMadeUp ? null : { bankName, accountNumber, accountHolder } };
      },
    },
    ListingLocker,
    ListingRecorder,
    ListingContentChecker,
    SellerObligations,
    PartnerChanger,
    ApplyAsPartnerHandler,
    ReviseApplicationHandler,
    RequestBankChangeHandler,
    CloseOwnAccountHandler,
    DecidePartnerHandler,
    DecideBankChangeHandler,
    UploadListingPhotosHandler,
    CreateListingHandler,
    EditListingHandler,
    SubmitListingHandler,
    HideOwnListingHandler,
    ModerateListingHandler,
    AcceptGuaranteeHandler,
    CancelGuaranteeHandler,
    RecordGuaranteeTransferHandler,
    GetPartnerHandler,
    ListPartnersHandler,
    GetListingHandler,
    ListListingsHandler,
    GetGuaranteesHandler,
  ],
})
export class MarketplaceModule {}
