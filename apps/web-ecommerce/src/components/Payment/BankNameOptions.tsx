import { receivingBanks } from '@/shared/banks';

// Suggests Vietnamese bank names while someone types where the shop should pay them, so staff read one familiar name per bank.
// The field stays free text: a bank missing from the list can still be entered.
export default function BankNameOptions({ id }: { id: string }) {
  return (
    <datalist id={id}>
      {receivingBanks.map((bank) => (
        <option key={bank.value} value={bank.label} />
      ))}
    </datalist>
  );
}
