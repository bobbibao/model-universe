'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { IChosenCodes } from './use-priced-bag';
import { CODE_PARAMS } from './use-voucher-check';

/** The codes the customer chose, first those of the link to this page: the assistant leads here with one. */
export const useChosenCodes = () => {
  const search = useSearchParams();
  const coupon = search.get(CODE_PARAMS.discount) ?? undefined;
  const freeship = search.get(CODE_PARAMS.freeship) ?? undefined;
  const linked: IChosenCodes = {
    ...(coupon !== undefined && { coupon }),
    ...(freeship !== undefined && { freeship }),
    typed: [coupon, freeship].filter((code) => code !== undefined),
  };
  const link = linked.typed.join(' ');
  const [chosen, setChosen] = useState({ link, codes: linked });
  if (chosen.link !== link) setChosen({ link, codes: linked });
  const setCodes = (codes: IChosenCodes): void => {
    setChosen({ link, codes });
  };
  return [chosen.codes, setCodes] as const;
};
