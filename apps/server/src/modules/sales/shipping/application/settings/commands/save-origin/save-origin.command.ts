import { Command } from '@nestjs/cqrs';
import type { IShippingOrigin } from '../../../../domain/settings/delivery-setup.js';

type TypedField = 'warehouseName' | 'phone' | 'address' | 'communeName' | 'districtName' | 'provinceName';

/** The warehouse is described by the carrier; without one the admin types its address. */
export interface ISaveOriginInput extends Omit<IShippingOrigin, TypedField> {
  readonly typed: Partial<Pick<IShippingOrigin, TypedField>>;
}

export class SaveOriginCommand extends Command<IShippingOrigin> {
  constructor(readonly input: ISaveOriginInput) {
    super();
  }
}
