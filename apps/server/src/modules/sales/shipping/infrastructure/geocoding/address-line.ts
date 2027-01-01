const WARD = /^(phường|xã|thị trấn|đặc khu)\s/i;
const DISTRICT = /^(quận|huyện|thị xã|thành phố)\s/i;
const PROVINCE = /^(thành phố|tỉnh)\s/i;

/** Parts of a street line that belong to the address itself: a house number, a lane, a block or a hamlet. */
const ADDRESS_PART =
  /^(\d|số\s|so\s|hẻm|hem\s|ngõ|ngách|kiệt|lô\s|block|tòa|toà|tầng|căn\s|kp\s|khu phố|ấp\s|thôn\s|tổ\s|đường\s|phố\s)/i;

/**
 * The map puts names of places around the street ("Lẩu Băng Chuyền, 12 Nguyễn Huệ"), and a waybill wants only the
 * street: the run of address parts from the first one, else the last part, else the line as it is.
 */
export const streetLine = (street: string): string => {
  // A name can also be joined with a dash ("Đại Học Bách Khoa - 268 Lý Thường Kiệt").
  const parts = street
    .split(/,|\s[-–]\s/)
    .map((part) => part.trim())
    .filter(Boolean);
  const start = parts.findIndex((part) => ADDRESS_PART.test(part));
  if (start < 0) return parts.length > 1 ? (parts.at(-1) ?? '') : street.trim();
  const after = parts.slice(start).findIndex((part) => !ADDRESS_PART.test(part));
  return parts.slice(start, after < 0 ? undefined : start + after).join(', ');
};

export interface IAddressParts {
  readonly street: string;
  readonly ward: string | null;
  readonly district: string | null;
  readonly province: string | null;
}

/** "12 Lê Lợi, phường Bến Nghé, quận 1, thành phố Hồ Chí Minh" by its parts, read from the end. */
export const splitAddress = (parts: readonly string[]): IAddressParts => {
  const rest = parts.map((part) => part.trim()).filter(Boolean);
  const takeLast = (pattern: RegExp): string | null => {
    const last = rest.at(-1);
    if (last === undefined || !pattern.test(last)) return null;
    rest.pop();
    return last;
  };
  // Without a province no carrier can use the line, so nothing else is guessed from it.
  const province = rest.length > 1 ? takeLast(PROVINCE) : null;
  const district = province && takeLast(DISTRICT);
  const ward = province && takeLast(WARD);
  return { street: streetLine(rest.join(', ')), ward, district, province };
};
