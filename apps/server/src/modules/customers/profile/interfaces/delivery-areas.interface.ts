import type { IDeliveryAddress } from '@mu/domain';

export interface IDeliveryAreas {
  /**
   * The address with the names the courier uses for its codes. Throws `ADDRESS_INVALID` when the ward is not in the
   * chosen district or province.
   */
  confirm(address: IDeliveryAddress): Promise<IDeliveryAddress>;
}
