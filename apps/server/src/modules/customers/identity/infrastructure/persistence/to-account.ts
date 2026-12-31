import { Account } from '../../domain/account.entity.js';
import type { UserModel } from './user.model.js';

/** Names every field, so the password hash never leaves the repositories by accident. */
export const toAccount = (row: UserModel): Account =>
  Account.restore({
    id: row.id as number,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    address: row.address,
    gender: row.gender,
    birthDate: row.birthDate,
    avatar: row.avatar,
    role: row.role,
    commerceScopes: row.commerceScopes,
    isActive: row.isActive,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  });
