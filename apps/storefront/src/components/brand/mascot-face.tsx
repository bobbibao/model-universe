import '@/styles/components/mascot.css';

/** The face of the ram in a round frame, where the shop speaks with somebody: the assistant. */
export const MascotFace = ({ size }: { readonly size: number }) => (
  <span className="mu-mascot-face" style={{ width: size, height: size }} aria-hidden="true" />
);
