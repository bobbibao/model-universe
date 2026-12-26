import { IdentityModule } from '../../customers/identity/index.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { receivingAccount } from '#platform/config/receiving-account.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { PaymentsModule } from '../../sales/payments/index.js';
import { AcceptGuaranteeHandler } from './application/guarantees/commands/accept-guarantee/accept-guarantee.handler.js';
import { ApplyAsPartnerHandler } from './application/partners/commands/apply-as-partner/apply-as-partner.handler.js';
import { CancelGuaranteeHandler } from './application/guarantees/commands/cancel-guarantee/cancel-guarantee.handler.js';
import { CloseOwnAccountHandler } from './application/partners/commands/close-own-account/close-own-account.handler.js';
import { CreateListingHandler } from './application/listings/commands/create-listing/create-listing.handler.js';
import { DecideBankChangeHandler } from './application/partners/commands/decide-bank-change/decide-bank-change.handler.js';
import { DecidePartnerHandler } from './application/partners/commands/decide-partner/decide-partner.handler.js';
import { EditListingHandler } from './application/listings/commands/edit-listing/edit-listing.handler.js';
import { HideOwnListingHandler } from './application/listings/commands/hide-own-listing/hide-own-listing.handler.js';
import { ModerateListingHandler } from './application/listings/commands/moderate-listing/moderate-listing.handler.js';
import { RecordGuaranteeTransferHandler } from './application/guarantees/commands/record-guarantee-transfer/record-guarantee-transfer.handler.js';
import { RequestBankChangeHandler } from './application/partners/commands/request-bank-change/request-bank-change.handler.js';
import { ReviseApplicationHandler } from './application/partners/commands/revise-application/revise-application.handler.js';
import { SubmitListingHandler } from './application/listings/commands/submit-listing/submit-listing.handler.js';
import { UploadListingPhotosHandler } from './application/listings/commands/upload-listing-photos/upload-listing-photos.handler.js';
import { CategoriesModule } from '../../catalog/categories/index.js';
import { ConditionsModule } from '../../catalog/conditions/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { EVIDENCE_STORE } from './application/shared/ports/evidence.store.interface.js';
import { GUARANTEE_REPOSITORY } from './application/guarantees/ports/guarantee.repository.interface.js';
import { LISTING_PHOTO_REPOSITORY } from './application/listings/ports/listing-photo.repository.interface.js';
import { LISTING_REPOSITORY } from './application/listings/ports/listing.repository.interface.js';
import {
  type IMarketplaceOptions,
  MARKETPLACE_OPTIONS,
} from './application/shared/ports/marketplace-options.interface.js';
import { PARTNER_REPOSITORY } from './application/partners/ports/partner.repository.interface.js';
import { GetGuaranteesHandler } from './application/guarantees/queries/get-guarantees/get-guarantees.handler.js';
import { GetListingHandler } from './application/listings/queries/get-listing/get-listing.handler.js';
import { GetPartnerHandler } from './application/partners/queries/get-partner/get-partner.handler.js';
import { GetSellerHandler } from './application/partners/queries/get-seller/get-seller.handler.js';
import { ListListingsHandler } from './application/listings/queries/list-listings/list-listings.handler.js';
import { ListPartnersHandler } from './application/partners/queries/list-partners/list-partners.handler.js';
import { ListingContentChecker } from './application/listings/services/listing-content.checker.js';
import { ListingLocker } from './application/listings/services/listing.locker.js';
import { ListingRecorder } from './application/listings/services/listing.recorder.js';
import { PartnerChanger } from './application/partners/services/partner.changer.js';
import { SellerObligations } from './application/partners/services/seller-obligations.js';
import { PartnerEventModel } from './infrastructure/persistence/partners/partner-event.model.js';
import { PartnerGuaranteePaymentModel } from './infrastructure/persistence/guarantees/partner-guarantee-payment.model.js';
import { PartnerGuaranteeModel } from './infrastructure/persistence/guarantees/partner-guarantee.model.js';
import { PartnerListingEventModel } from './infrastructure/persistence/listings/partner-listing-event.model.js';
import { PartnerMediaModel } from './infrastructure/persistence/partners/partner-media.model.js';
import { PartnerProfileModel } from './infrastructure/persistence/partners/partner-profile.model.js';
import { MediaEvidenceStore } from './infrastructure/media/media-evidence.store.js';
import { SequelizeGuaranteeRepository } from './infrastructure/persistence/guarantees/sequelize-guarantee.repository.js';
import { SequelizeListingPhotoRepository } from './infrastructure/persistence/listings/sequelize-listing-photo.repository.js';
import { SequelizeListingRepository } from './infrastructure/persistence/listings/sequelize-listing.repository.js';
import { SequelizePartnerRepository } from './infrastructure/persistence/partners/sequelize-partner.repository.js';
import { AdminPartnerListingController } from './presentation/admin/admin-partner-listing.controller.js';
import { AdminPartnerController } from './presentation/admin/admin-partner.controller.js';
import { ListingGuaranteeController } from './presentation/customer/listing-guarantee.controller.js';
import { PartnerListingController } from './presentation/customer/partner-listing.controller.js';
import { PartnerController } from './presentation/customer/partner.controller.js';
import { SellerController } from './presentation/customer/seller.controller.js';
import { PoliciesModule } from '../../operations/policies/index.js';

@Module({
  imports: [
    CategoriesModule,
    ConditionsModule,
    CqrsModule,
    IdentityModule,
    MediaModule,
    OrdersModule,
    PaymentsModule,
    PoliciesModule,
    ProductsModule,
    SequelizeModule.forFeature([
      PartnerProfileModel,
      PartnerEventModel,
      PartnerListingEventModel,
      PartnerMediaModel,
      PartnerGuaranteeModel,
      PartnerGuaranteePaymentModel,
    ]),
  ],
  controllers: [
    PartnerController,
    SellerController,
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
    { provide: EVIDENCE_STORE, useClass: MediaEvidenceStore },
    {
      provide: MARKETPLACE_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IMarketplaceOptions => ({
        receivingAccount: receivingAccount({
          SHOP_BANK_NAME: config.get('SHOP_BANK_NAME', { infer: true }),
          SHOP_BANK_ACCOUNT: config.get('SHOP_BANK_ACCOUNT', { infer: true }),
          SHOP_BANK_HOLDER: config.get('SHOP_BANK_HOLDER', { infer: true }),
        }),
      }),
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
    GetSellerHandler,
    ListPartnersHandler,
    GetListingHandler,
    ListListingsHandler,
    GetGuaranteesHandler,
  ],
})
export class MarketplaceModule {}
