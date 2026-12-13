'use client';
import React from 'react';
import { RestockAlertsProvider } from '@/shared/client/providers/RestockAlertsProvider';
import { WishlistProvider } from '@/shared/client/providers/WishlistProvider';
import StoreHeader from '@/components/StoreHeader';
import StoreFooter from '@/components/StoreFooter';
import FloatingContact from '@/components/Contact/FloatingContact';
import AttributionCapture from '@/components/Tracking/AttributionCapture';
import ConsentBanner from '@/components/Tracking/ConsentBanner';
import TrackingTags from '@/components/Tracking/TrackingTags';
import PointsRewardHost from '@/core/client/features/loyalty/PointsReward';
import SaleSplash from '@/core/client/features/sales/SaleSplash';
import ReviewPrompt from '@/core/client/features/shop/components/ReviewPrompt';

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <RestockAlertsProvider>
      <WishlistProvider>
        <div className="mu-shell flex min-h-screen flex-col">
          <StoreHeader />
          <main className="flex-1">{children}</main>
          <StoreFooter />
          <FloatingContact />
          <ReviewPrompt />
          <PointsRewardHost />
          <SaleSplash />
          <AttributionCapture />
          <TrackingTags />
          <ConsentBanner />
        </div>
      </WishlistProvider>
    </RestockAlertsProvider>
  );
}
