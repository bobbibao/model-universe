'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Avatar as AvatarPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../lib/cn';

export const avatarVariants = cva(
  'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold',
  {
    variants: {
      size: {
        xs: 'h-7 w-7 text-[0.6875rem]',
        sm: 'h-8 w-8 text-xs',
        md: 'h-10 w-10 text-sm',
        lg: 'h-12 w-12 text-base',
        xl: 'h-16 w-16 text-lg',
      },
      tone: {
        brand: 'bg-brand text-brand-ink',
        navy: 'bg-navy-950 text-white dark:bg-navy-800',
        gold: 'bg-gold-soft text-gold-deep ring-1 ring-inset ring-gold/45 dark:bg-gold/20 dark:text-gold-light',
        mist: 'bg-mist-deep text-mist-ink',
        neutral: 'bg-fill text-ink dark:bg-meta-4 dark:text-bodydark1',
      },
    },
    defaultVariants: {
      size: 'md',
      tone: 'brand',
    },
  },
);

export interface IAvatarInitialsInput {
  readonly name?: string | null | undefined;
  readonly firstName?: string | null | undefined;
  readonly lastName?: string | null | undefined;
  readonly fallbackText?: string | null | undefined;
}

export const getAvatarInitials = ({ name, firstName, lastName, fallbackText }: IAvatarInitialsInput = {}): string => {
  const trimmedFirst = firstName?.trim() ?? '';
  const trimmedLast = lastName?.trim() ?? '';
  if (trimmedFirst.length > 0 || trimmedLast.length > 0) {
    const lastChar = Array.from(trimmedLast)[0] ?? '';
    const firstChar = Array.from(trimmedFirst)[0] ?? '';
    return `${lastChar}${firstChar}`.toUpperCase();
  }

  const trimmedName = name?.trim() ?? '';
  if (trimmedName.length > 0) {
    const words = trimmedName.split(/\s+/).filter((word) => word.length > 0);
    const firstWord = words[0] ?? '';
    if (words.length === 1) {
      return (Array.from(firstWord)[0] ?? '?').toUpperCase();
    }
    const lastWord = words[words.length - 1] ?? '';
    return `${Array.from(firstWord)[0] ?? ''}${Array.from(lastWord)[0] ?? ''}`.toUpperCase();
  }

  const trimmedFallback = fallbackText?.trim() ?? '';
  if (trimmedFallback.length > 0) {
    return Array.from(trimmedFallback).slice(0, 2).join('').toUpperCase();
  }

  return '?';
};

export interface IAvatarProps
  extends
    Omit<ComponentPropsWithRef<typeof AvatarPrimitive.Root>, 'children'>,
    VariantProps<typeof avatarVariants>,
    IAvatarInitialsInput {
  readonly src?: string | null | undefined;
  readonly alt?: string | undefined;
  readonly delayMs?: number | undefined;
  readonly imageClassName?: string | undefined;
  readonly fallbackClassName?: string | undefined;
}

export const Avatar = ({
  src,
  alt,
  name,
  firstName,
  lastName,
  fallbackText,
  delayMs,
  size = 'md',
  tone = 'brand',
  className,
  imageClassName,
  fallbackClassName,
  ...rest
}: IAvatarProps) => {
  const initials = getAvatarInitials({ name, firstName, lastName, fallbackText });
  const trimmedSrc = src?.trim() ?? '';
  const hasImageSrc = trimmedSrc.length > 0;
  const fullNameFromParts = [lastName?.trim() ?? '', firstName?.trim() ?? ''].filter(Boolean).join(' ');
  const resolvedAlt = alt ?? name?.trim() ?? fullNameFromParts;

  return (
    <AvatarPrimitive.Root className={cn(avatarVariants({ size, tone }), className)} {...rest}>
      {hasImageSrc && (
        <AvatarPrimitive.Image
          src={trimmedSrc}
          alt={resolvedAlt}
          className={cn('aspect-square h-full w-full object-cover', imageClassName)}
        />
      )}
      <AvatarPrimitive.Fallback
        delayMs={delayMs}
        className={cn('flex h-full w-full items-center justify-center leading-none', fallbackClassName)}
      >
        {initials}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
};
