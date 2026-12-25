/** The keyboard of a phone leaves little room under a field: it goes to the top, so that its choices are in view. */
export const makeRoomFor = (field: HTMLElement): void => {
  if (matchMedia('(max-width: 767px)').matches) field.scrollIntoView({ block: 'start', behavior: 'smooth' });
};
