import { Inject, Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { IPage } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { containsPattern } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { contactReceivedEvent } from '#events/engagement.events.js';
import type { ContactDto, ListContactsDto, SendContactDto, SetContactStatusDto } from '../dto/contact.dto.js';
import { ContactMessageModel } from '../models/contact-message.model.js';

const SEARCHED = ['name', 'email', 'phone', 'message'];

const toContact = (row: ContactMessageModel): ContactDto => ({
  id: row.id as number,
  name: row.name,
  email: row.email,
  phone: row.phone,
  company: row.company,
  message: row.message,
  status: row.status,
  createdAt: (row.createdAt as Date).toISOString(),
});

/** What people write in the contact form. */
@Injectable()
export class ContactsService {
  constructor(
    private readonly sequelize: Sequelize,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  /** The same message sent again while nobody handled the first one is one message. */
  receive(contact: SendContactDto): Promise<void> {
    return this.unitOfWork.run(async (unit) => {
      const transaction = toSequelizeTransaction(unit);
      const { email, message } = contact;
      await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('contact_message'), hashtext(:email))`, {
        replacements: { email },
        transaction,
      });
      if (await ContactMessageModel.count({ where: { email, message, status: 'NEW' }, transaction })) return;
      const row = await ContactMessageModel.create({ ...contact }, { transaction });
      const received = contactReceivedEvent.of({ messageId: row.id as number, senderName: contact.name });
      await this.events.publish([received], { transaction: unit });
    });
  }

  async list({ page, perPage, q, status }: ListContactsDto): Promise<IPage<ContactDto>> {
    const { rows, count } = await ContactMessageModel.findAndCountAll({
      where: {
        ...(status && { status }),
        ...(q && { [Op.or]: SEARCHED.map((column) => ({ [column]: { [Op.iLike]: containsPattern(q) } })) }),
      },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toContact), page, perPage, total: count };
  }

  /** What came from this email address, the latest first. */
  async listFrom(email: string, limit: number): Promise<ContactDto[]> {
    const rows = await ContactMessageModel.findAll({
      where: { email: email.toLowerCase() },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
    });
    return rows.map(toContact);
  }

  async setStatus(id: number, { status }: SetContactStatusDto): Promise<ContactDto> {
    const row = await ContactMessageModel.findByPk(id);
    if (!row) throw new NotFoundError('The message was not found.');
    return toContact(await row.update({ status }));
  }
}
