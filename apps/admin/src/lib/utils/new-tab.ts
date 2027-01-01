/** A tab opened by the click itself, before its address is known: a tab opened after an answer counts as a pop-up. */
export const openTab = () => {
  const tab = globalThis.open('', '_blank');
  if (tab) tab.opener = null;
  return {
    show: (address: string): void => {
      if (tab) tab.location.href = address;
      else globalThis.location.assign(address);
    },
    close: (): void => {
      tab?.close();
    },
  };
};
