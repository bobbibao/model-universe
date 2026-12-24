import type { IAccountProps } from './account.entity.js';

/** Somebody who wrote something everybody can read. */
export interface IPublicAuthor {
  readonly name: string;
  readonly avatar: string | null;
}

const WITHOUT_NAME = 'Khách hàng';

const capitalized = (word: string): string => {
  const lower = word.toLocaleLowerCase('vi');
  return lower.charAt(0).toLocaleUpperCase('vi') + lower.slice(1);
};

/** The given name and the initial of the family ("Cường T."): never the full name, and never the email address. */
export const publicAuthor = ({
  firstName,
  lastName,
  avatar,
}: Pick<IAccountProps, 'firstName' | 'lastName' | 'avatar'>): IPublicAuthor => {
  const words = `${lastName} ${firstName}`.split(/\s+/).filter(Boolean);
  const [family, given] = [words[0], words.at(-1)];
  if (!family || !given) return { name: WITHOUT_NAME, avatar };
  const name = capitalized(given);
  return { name: words.length === 1 ? name : `${name} ${family.charAt(0).toLocaleUpperCase('vi')}.`, avatar };
};
