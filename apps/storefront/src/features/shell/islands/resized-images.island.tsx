'use client';

import { ImageSourceProvider, type ImageSourceResolver } from '@mu/ui';
import { getImageProps } from 'next/image';
import type { ReactNode } from 'react';

/** Pictures of goods come from other addresses in the size of a desktop; Next.js serves each in the width of its place. */
const resizedSource: ImageSourceResolver = (src, sizes) => {
  if (!/^https?:\/\//.test(src)) return { src };
  const { props } = getImageProps({ src, alt: '', fill: true, ...(sizes !== undefined && { sizes }) });
  return { src: props.src, srcSet: props.srcSet };
};

export const ResizedImages = ({ children }: { readonly children: ReactNode }) => (
  <ImageSourceProvider resolveSource={resizedSource}>{children}</ImageSourceProvider>
);
