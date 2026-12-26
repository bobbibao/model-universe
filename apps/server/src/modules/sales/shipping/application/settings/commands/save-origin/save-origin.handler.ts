import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { IShippingOrigin } from '../../../../domain/settings/delivery-setup.js';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../../../shipments/ports/carrier-gateway.interface.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../ports/delivery-settings.interface.js';
import { type ISaveOriginInput, SaveOriginCommand } from './save-origin.command.js';

@CommandHandler(SaveOriginCommand)
export class SaveOriginHandler implements ICommandHandler<SaveOriginCommand> {
  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
  ) {}

  async execute({ input }: SaveOriginCommand): Promise<IShippingOrigin> {
    const { typed, ...choices } = input;
    const origin = { ...(await this.describe(choices.warehouseCode, typed)), ...choices };
    await this.settings.saveOrigin(origin);
    return origin;
  }

  private async describe(warehouseCode: string, typed: ISaveOriginInput['typed']) {
    if (!this.carriers.isEnabled) {
      const { provinceName, districtName } = typed;
      if (!provinceName || !districtName)
        throw new InvalidRequestError('Enter the province and the district of the warehouse.');
      return {
        warehouseName: typed.warehouseName ?? warehouseCode,
        phone: typed.phone ?? null,
        address: typed.address ?? '',
        communeName: typed.communeName ?? '',
        districtName,
        provinceName,
      };
    }
    const warehouse = (await this.carriers.listWarehouses()).find(({ code }) => code === warehouseCode);
    if (!warehouse?.isActive)
      throw new InvalidRequestError('This is not an active warehouse of the shop at SuperAI.', {
        reason: 'WAREHOUSE_INVALID',
      });
    const { name: warehouseName, phone, address, communeName, districtName, provinceName } = warehouse;
    return { warehouseName, phone, address, communeName, districtName, provinceName };
  }
}
