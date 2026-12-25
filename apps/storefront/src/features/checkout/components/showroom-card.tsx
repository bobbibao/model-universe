'use client';

import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/line-icon';
import type { Showroom } from '../utils/checkout';

export const showroomMapUrl = ({ latitude, longitude, address, city }: Showroom): string => {
  const place = latitude && longitude ? `${String(latitude)},${String(longitude)}` : `${address}, ${city}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
};

/** Where to come, when it is open, how to call and the way there. */
export const ShowroomCard = ({ showroom }: { readonly showroom: Showroom }) => {
  const t = useTranslations('meeting');
  const { name, address, city, openingHours, phone, directions } = showroom;
  return (
    <div className="showroom-card">
      <span className="delivery-address-icon">
        <LineIcon name="pin" size={18} />
      </span>
      <div className="showroom-card-text">
        <strong>{name}</strong>
        <span>
          {address}
          {address.includes(city) ? '' : `, ${city}`}
        </span>
        {(openingHours ?? phone) && <small>{[openingHours, phone].filter(Boolean).join(' · ')}</small>}
        {directions && <small>{directions}</small>}
      </div>
      <div className="showroom-card-actions">
        <a className="delivery-address-change" href={showroomMapUrl(showroom)} target="_blank" rel="noreferrer">
          {t('directions')}
        </a>
        {phone && (
          <a className="showroom-call" href={`tel:${phone.replace(/\s+/g, '')}`}>
            {t('call')}
          </a>
        )}
      </div>
    </div>
  );
};
