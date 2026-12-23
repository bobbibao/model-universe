/** "Mô hình Đỏ 1/144" as part of a web address: mo-hinh-do-1-144. Empty when the text has no letter or digit. */
export const slugify = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');
