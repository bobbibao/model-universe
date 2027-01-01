import { QueryTypes, type Sequelize } from 'sequelize';

/** Writes one row; the names are those of the table, which also fills what is left out. */
export const insertRow = async (
  sequelize: Sequelize,
  table: string,
  columns: Readonly<Record<string, unknown>>,
): Promise<number> => {
  const names = Object.keys(columns);
  const [added] = await sequelize.query<{ id: number }>(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map((name) => `:${name}`).join(', ')}) RETURNING id`,
    { replacements: columns, type: QueryTypes.SELECT },
  );
  return added!.id;
};
