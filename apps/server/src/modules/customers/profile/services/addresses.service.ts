import { createHash } from 'node:crypto';
import { formatDeliveryAddress, type IDeliveryAddress, type IRecipient, savedAddressKey } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import type { Order, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { AddAddressDto, AddressDto, ChangeAddressDto } from '../dto/address.dto.js';
import { AddressModel } from '../models/address.model.js';
import type { IDeliveryAreas } from '../interfaces/delivery-areas.interface.js';

const MAX_ADDRESSES = 20;
const MAX_LABEL_LENGTH = 80;
const LATEST_FIRST: Order = [
  ['updatedAt', 'DESC'],
  ['id', 'DESC'],
];

const toAddress = ({ id, label, shipping, delivery, version }: AddressModel): AddressDto => ({
  id: id as number,
  label,
  shipping,
  delivery,
  version,
});

const recipientAt = (delivery: IDeliveryAddress, contact: Pick<IRecipient, 'recipientName' | 'phone'>): IRecipient => ({
  recipientName: contact.recipientName,
  phone: contact.phone,
  address: delivery.street,
  ward: delivery.communeName,
  district: delivery.districtName,
  city: delivery.provinceName,
});

/** The address book of a customer: each place once, however it was written, and at most twenty of them. */
@Injectable()
export class AddressesService {
  private areas: IDeliveryAreas | undefined;

  constructor(private readonly sequelize: Sequelize) {}

  /** The module of the courier calls this at startup. Without a courier the typed names count. */
  confirmAreasWith(areas: IDeliveryAreas): void {
    this.areas = areas;
  }

  async list(userId: number): Promise<AddressDto[]> {
    const rows = await AddressModel.findAll({ where: { userId }, order: LATEST_FIRST, limit: MAX_ADDRESSES });
    return rows.map(toAddress);
  }

  /** `null` when the customer has no such address, also when it is somebody else's. */
  async find(userId: number, id: number): Promise<AddressDto | null> {
    const row = await AddressModel.findOne({ where: { id, userId } });
    return row && toAddress(row);
  }

  async add(userId: number, { requestKey, ...entered }: AddAddressDto): Promise<AddressDto> {
    const address = await this.confirmed(entered);
    return this.changeBook(userId, async (transaction) => {
      const saved = await AddressModel.findAll({ where: { userId }, order: LATEST_FIRST, transaction });
      const repeated = saved.find((row) => row.requestKey === requestKey);
      if (repeated) {
        const isSameRequest =
          repeated.label === address.label &&
          Object.entries(address.shipping).every(
            ([field, value]) => repeated.shipping[field as keyof typeof address.shipping] === value,
          );
        if (!isSameRequest)
          throw new ConflictError('This request key was used for another address.', { reason: 'ADDRESS_CHANGED' });
        return toAddress(repeated);
      }
      const key = savedAddressKey(address.shipping, address.delivery);
      const same = saved.find((row) => savedAddressKey(row.shipping, row.delivery) === key);
      if (same) {
        const delivery = address.delivery ?? same.delivery;
        return toAddress(await same.update({ ...address, delivery, version: same.version + 1 }, { transaction }));
      }
      if (saved.length >= MAX_ADDRESSES)
        throw new ConflictError(`Save at most ${MAX_ADDRESSES} delivery addresses.`, { reason: 'ADDRESS_LIMIT' });
      return toAddress(await AddressModel.create({ ...address, userId, requestKey }, { transaction }));
    });
  }

  /** An address that becomes the same as another one replaces it. */
  async change(userId: number, id: number, { expectedVersion, ...entered }: ChangeAddressDto): Promise<AddressDto> {
    const address = await this.confirmed(entered);
    return this.changeBook(userId, async (transaction) => {
      const row = await this.ownAddress(userId, id, expectedVersion, transaction);
      await row.update({ ...address, version: row.version + 1 }, { transaction });
      const key = savedAddressKey(address.shipping, address.delivery);
      const saved = await AddressModel.findAll({ where: { userId }, order: LATEST_FIRST, transaction });
      await saved
        .find((other) => other.id !== id && savedAddressKey(other.shipping, other.delivery) === key)
        ?.destroy({ transaction });
      return toAddress(row);
    });
  }

  remove(userId: number, id: number, expectedVersion: number): Promise<void> {
    return this.changeBook(userId, async (transaction) => {
      const row = await this.ownAddress(userId, id, expectedVersion, transaction);
      await row.destroy({ transaction });
    });
  }

  /** Puts the address of an order at the top of the book; a full book stays as it is. */
  remember(
    userId: number,
    contact: Pick<IRecipient, 'recipientName' | 'phone'>,
    delivery: IDeliveryAddress,
  ): Promise<void> {
    const shipping = recipientAt(delivery, contact);
    const key = savedAddressKey(shipping, delivery);
    return this.changeBook(userId, async (transaction) => {
      const saved = await AddressModel.findAll({ where: { userId }, order: LATEST_FIRST, transaction });
      const same = saved.find((row) => savedAddressKey(row.shipping, row.delivery) === key);
      if (same) {
        same.delivery ??= delivery;
        same.changed('updatedAt', true);
        await same.save({ transaction });
      } else if (saved.length < MAX_ADDRESSES) {
        const requestKey = `checkout-${createHash('sha256').update(key).digest('hex').slice(0, 40)}`;
        const label = formatDeliveryAddress(delivery).slice(0, MAX_LABEL_LENGTH);
        await AddressModel.create(
          { userId, requestKey, label, delivery, shipping: { ...shipping, note: '' } },
          { transaction },
        );
      }
    });
  }

  private async confirmed<T extends Omit<AddAddressDto, 'requestKey'>>(address: T): Promise<T> {
    if (address.delivery === null) return address;
    const delivery = this.areas ? await this.areas.confirm(address.delivery) : address.delivery;
    const { provinceName, districtCode, districtName, communeName } = delivery;
    if (!provinceName || !communeName || (districtCode && !districtName))
      throw new InvalidRequestError('Choose the province, the district and the ward.', {
        reason: 'ADDRESS_INCOMPLETE',
      });
    return {
      ...address,
      delivery,
      shipping: { ...address.shipping, ...recipientAt(delivery, address.shipping) },
    };
  }

  private async ownAddress(
    userId: number,
    id: number,
    expectedVersion: number,
    transaction: Transaction,
  ): Promise<AddressModel> {
    const row = await AddressModel.findOne({ where: { id, userId }, transaction });
    if (!row) throw new NotFoundError('The address was not found.');
    if (row.version !== expectedVersion)
      throw new ConflictError('The address was changed in the meantime.', { reason: 'ADDRESS_CHANGED' });
    return row;
  }

  /** One change of a book at a time, so that two requests cannot save one place twice or pass the limit. */
  private changeBook<T>(userId: number, change: (transaction: Transaction) => Promise<T>): Promise<T> {
    return this.sequelize.transaction(async (transaction) => {
      await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('address_book'), :userId)`, {
        replacements: { userId },
        transaction,
      });
      return change(transaction);
    });
  }
}
