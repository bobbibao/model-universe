import { useId } from 'react';

export type ChannelName = 'zalo' | 'messenger' | 'facebook' | 'tiktok';

const TIKTOK_NOTE =
  'M448 209.91a210.06 210.06 0 0 1-122.77-39.25v178.72A162.55 162.55 0 1 1 185 188.31v89.89a74.62 74.62 0 1 0 52.23 71.18V0h88a121.18 121.18 0 0 0 1.86 22.17A122.18 122.18 0 0 0 381 102.39a121.43 121.43 0 0 0 67 20.14z';

const Glyph = ({ name, gradientId }: { readonly name: ChannelName; readonly gradientId: string }) => {
  switch (name) {
    case 'zalo':
      return (
        <>
          <circle cx="14" cy="14" r="14" fill="#0068FF" />
          <path fill="#fff" d="M10.5 7h7a6 6 0 0 1 0 12h-5.2l-3.6 2.4.7-2.9A6 6 0 0 1 10.5 7Z" />
          <path
            fill="#0068FF"
            transform="translate(6.8 5.8) scale(.6)"
            d="M12.49 10.272v-.45h1.347v6.322h-.77a.576.576 0 0 1-.577-.573v.001a3.27 3.27 0 0 1-1.938.632a3.284 3.284 0 0 1-3.284-3.282a3.284 3.284 0 0 1 3.284-3.282a3.27 3.27 0 0 1 1.937.632zM6.919 7.79v.205c0 .382-.051.694-.3 1.06l-.03.034a8 8 0 0 0-.242.285L2.024 14.8h4.895v.768a.576.576 0 0 1-.577.576H0v-.362c0-.443.11-.641.25-.847L4.858 9.23H.192V7.79zm8.551 8.354a.48.48 0 0 1-.48-.48V7.79h1.441v8.354zM20.693 9.6a3.306 3.306 0 1 1 .002 6.612a3.306 3.306 0 0 1-.002-6.612m-10.14 5.253a1.932 1.932 0 1 0 0-3.863a1.932 1.932 0 0 0 0 3.863m10.14-.003a1.945 1.945 0 1 0 0-3.89a1.945 1.945 0 0 0 0 3.89"
          />
        </>
      );
    case 'facebook':
      return (
        <>
          <circle cx="14" cy="14" r="14" fill="#0866FF" />
          <path
            fill="#fff"
            transform="translate(9.3 6.5) scale(.0293)"
            d="M279.14 288l14.22-92.66h-88.91v-60.13c0-25.35 12.42-50.06 52.24-50.06h40.42V6.26S260.43 0 225.36 0c-73.22 0-121.08 44.38-121.08 124.72v70.62H22.89V288h81.39v224h100.17V288z"
          />
        </>
      );
    case 'messenger':
      return (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#0866FF" />
              <stop offset=".6" stopColor="#A033FF" />
              <stop offset="1" stopColor="#FF5C87" />
            </linearGradient>
          </defs>
          <circle cx="14" cy="14" r="14" fill={`url(#${gradientId})`} />
          <path
            fill="#fff"
            d="m7.5 17.2 3.6-5.7a1.8 1.8 0 0 1 2.6-.5l2.9 2.1 4-3-3.6 5.7a1.8 1.8 0 0 1-2.6.5l-2.9-2.1z"
          />
        </>
      );
    case 'tiktok':
      return (
        <>
          <circle cx="14" cy="14" r="14" fill="#000" />
          <g transform="translate(7.9 7) scale(.0273)">
            <path fill="#25F4EE" transform="translate(-14 -14)" d={TIKTOK_NOTE} />
            <path fill="#FE2C55" transform="translate(14 14)" d={TIKTOK_NOTE} />
            <path fill="#fff" d={TIKTOK_NOTE} />
          </g>
        </>
      );
  }
};

/** The mark of a messenger or a network, in its own colors. Whatever holds it says its name. */
export const ChannelMark = ({ name, size = 28 }: { readonly name: ChannelName; readonly size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
    <Glyph name={name} gradientId={useId()} />
  </svg>
);
