import { useDebouncedValue } from '@mu/ui';
import { useEffect, useState } from 'react';
import { TextField } from '../../../components/forms/fields';
import { problemMessage } from '../../../lib/api/api-problem';
import { type CustomerMatch, findCustomers } from '../utils/direct-sale';

const SEARCH_MIN = 2;

interface ICustomerPickerProps {
  readonly hint: string;
  readonly onPick: (customer: CustomerMatch) => void;
}

/** Finds the account of a customer. Somebody without one is sold to as a guest. */
export const CustomerPicker = ({ hint, onPick }: ICustomerPickerProps) => {
  const [text, setText] = useState('');
  const wanted = useDebouncedValue(text.trim());
  const [found, setFound] = useState<readonly CustomerMatch[]>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (wanted.length < SEARCH_MIN) return;
    let isCurrent = true;
    const search = async (): Promise<void> => {
      try {
        const customers = await findCustomers(wanted);
        if (!isCurrent) return;
        setFound(customers);
        setProblem(undefined);
      } catch (error) {
        if (isCurrent) setProblem(problemMessage(error));
      }
    };
    void search();
    return () => {
      isCurrent = false;
    };
  }, [wanted]);

  return (
    <div className="flex flex-col gap-2">
      <TextField
        label="Tìm khách đã có tài khoản"
        hint={hint}
        type="search"
        autoComplete="off"
        value={text}
        error={problem}
        onValueChange={setText}
      />
      {text.trim().length >= SEARCH_MIN && found ? (
        <>
          <p role="status" className="sr-only">
            {found.length === 0 ? 'Không tìm thấy khách hàng.' : `Tìm thấy ${found.length} khách hàng.`}
          </p>
          <ul
            aria-label="Khách hàng tìm thấy"
            className="max-h-72 overflow-y-auto rounded-control border border-ivory-line dark:border-strokedark"
          >
            {found.length === 0 ? (
              <li className="px-4 py-3 text-sm text-muted dark:text-bodydark">Không tìm thấy khách hàng.</li>
            ) : null}
            {found.map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(customer);
                  }}
                  className="flex min-h-11 w-full cursor-pointer flex-col px-4 py-2 text-left text-sm hover:bg-fill dark:hover:bg-meta-4"
                >
                  <span className="font-medium">{customer.name}</span>
                  <span className="text-xs wrap-anywhere text-muted dark:text-bodydark">
                    {[customer.phone, customer.email].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
};
