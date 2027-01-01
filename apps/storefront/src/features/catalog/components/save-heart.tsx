const HEART =
  'M12 20.5s-7.5-4.6-9.3-9.4C1.6 8 3.5 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.4 3.5 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4Z';

export const SaveHeart = ({ size }: { readonly size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d={HEART} />
  </svg>
);
