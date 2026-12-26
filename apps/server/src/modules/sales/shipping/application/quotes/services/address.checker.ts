import { Inject, Injectable } from '@nestjs/common';
import { type IDeliveryAddress, isTwoLevelAddress } from '@mu/domain';
import { InvalidRequestError } from '#common/domain/errors.js';
import { CARRIER_GATEWAY, type IArea, type ICarrierGateway } from '../../shipments/ports/carrier-gateway.interface.js';

/** Names always come from the carrier, never from the page; without a carrier the address is taken as typed. */
@Injectable()
export class AddressChecker {
  constructor(@Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway) {}

  async confirm(address: IDeliveryAddress): Promise<IDeliveryAddress> {
    const { provinceCode, districtCode, communeCode } = address;
    const isTwoLevel = isTwoLevelAddress(address);
    if (!this.carriers.isEnabled) {
      if (!address.provinceName || !address.communeName || (!isTwoLevel && !address.districtName))
        throw new InvalidRequestError('Choose the province, the district and the ward.', {
          reason: 'ADDRESS_INCOMPLETE',
        });
      return isTwoLevel ? { ...address, districtCode: '', districtName: '' } : address;
    }
    const { name: provinceName } = pick(await this.carriers.listProvinces(isTwoLevel ? 2 : 3), provinceCode);
    if (isTwoLevel) {
      const { name: communeName } = pick(await this.carriers.listCommunes({ provinceCode }), communeCode);
      return { ...address, provinceName, districtCode: '', districtName: '', communeName };
    }
    const { name: districtName } = pick(await this.carriers.listDistricts(provinceCode), districtCode);
    const { name: communeName } = pick(await this.carriers.listCommunes({ districtCode }), communeCode);
    return { ...address, provinceName, districtName, communeName };
  }
}

const pick = (areas: readonly IArea[], code: string): IArea => {
  const area = areas.find((candidate) => candidate.code === code);
  if (!area)
    throw new InvalidRequestError('The ward does not belong to this district and province. Choose it again.', {
      reason: 'ADDRESS_INVALID',
    });
  return area;
};
