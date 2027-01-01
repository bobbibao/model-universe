import { BANKS } from '@mu/domain';

/** Suggests the names of banks while somebody types where the shop should pay them; any other name can be typed. */
export const BankNameOptions = ({ id }: { readonly id: string }) => (
  <datalist id={id}>
    {BANKS.map(({ bin, label }) => (
      <option key={bin} value={label} />
    ))}
  </datalist>
);
