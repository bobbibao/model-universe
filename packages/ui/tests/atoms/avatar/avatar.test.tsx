import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, getAvatarInitials } from '../../../src/atoms/avatar/avatar';

describe('getAvatarInitials', () => {
  it('preserves Vietnamese lastName + firstName order from UserAvatar', () => {
    expect(getAvatarInitials({ firstName: 'An', lastName: 'Nguyễn' })).toBe('NA');
    expect(getAvatarInitials({ firstName: 'đạt', lastName: 'đặng' })).toBe('ĐĐ');
  });

  it('handles partial firstName or lastName', () => {
    expect(getAvatarInitials({ firstName: 'Minh' })).toBe('M');
    expect(getAvatarInitials({ lastName: 'Trần' })).toBe('T');
  });

  it('extracts first and last word initials from full name', () => {
    expect(getAvatarInitials({ name: 'Nguyễn Văn An' })).toBe('NA');
    expect(getAvatarInitials({ name: '  Minh  ' })).toBe('M');
  });

  it('falls back to fallbackText or question mark when names are empty', () => {
    expect(getAvatarInitials({ fallbackText: 'mu' })).toBe('MU');
    expect(getAvatarInitials({})).toBe('?');
    expect(getAvatarInitials({ name: '   ' })).toBe('?');
  });
});

describe('Avatar', () => {
  it('renders initials fallback when src is absent', () => {
    render(<Avatar firstName="An" lastName="Nguyễn" size="lg" tone="navy" />);
    expect(screen.getByText('NA')).toBeInTheDocument();
  });

  it('renders default ? fallback when no user identity is given', () => {
    render(<Avatar />);
    expect(screen.getByText('?')).toBeInTheDocument();
  });
});
