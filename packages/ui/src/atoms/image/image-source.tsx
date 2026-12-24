'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface IImageSource {
  readonly src: string;
  /** The same picture in several widths, so that a phone does not load the one of a desktop. */
  readonly srcSet?: string | undefined;
}

export type ImageSourceResolver = (src: string, sizes: string | undefined) => IImageSource;

const ImageSourceContext = createContext<ImageSourceResolver>((src) => ({ src }));

export interface IImageSourceProviderProps {
  readonly resolveSource: ImageSourceResolver;
  readonly children: ReactNode;
}

/** How an app that can resize pictures gives them to every `Image` below; without it they load as they are. */
export const ImageSourceProvider = ({ resolveSource, children }: IImageSourceProviderProps) => (
  <ImageSourceContext value={resolveSource}>{children}</ImageSourceContext>
);

export const useImageSource = (): ImageSourceResolver => useContext(ImageSourceContext);
