// Vietnamese administrative names compared without accents and without their unit prefix ("Thành phố", "Tỉnh",
// "Quận", "Phường"...), so "q1", "quan 1" and "Quận 1" or "ha noi" and "Thành phố Hà Nội" meet. Shared by the address
// picker (SuperAI's lists, the 2025 lists) and the server's 2025 ⇄ legacy conversion.
export const plainName = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

export const bareName = (value: string) =>
  plainName(value)
    .replace(
      /^(?:(?:thanh pho|tinh|quan|huyen|thi xa|phuong|xa|thi tran|dac khu)\s+|(?:tp|q|h|tx|p|x|tt)\.\s*|[qp](?=\d))/,
      '',
    )
    .replace(/^0+(?=\d)/, '');

export const sameAreaName = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && bareName(a) === bareName(b);
