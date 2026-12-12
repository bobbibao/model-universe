'use client';

import Api from './Api';
import { REVIEW_API } from './endpoint';
import type { MyReview, PendingReview, ReviewReward } from '@/shared/review-rewards';

export interface ReviewMediaItem {
  type: 'image' | 'video';
  url: string;
  name?: string;
}

export interface ReviewInput {
  productId: number;
  rating: number;
  title: string;
  content: string;
  media?: ReviewMediaItem[];
  tags?: string[];
}

export default class ReviewApi {
  static async getEligibility(productId: number): Promise<{ canReview: boolean; reason?: string } | undefined> {
    try {
      const response = await Api.get(REVIEW_API.GET_ELIGIBILITY(productId));
      return response.data;
    } catch (error) {
      return undefined;
    }
  }

  static async uploadMedia(files: File[]): Promise<ReviewMediaItem[]> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    const response = await Api.post(REVIEW_API.UPLOAD_MEDIA, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data?.data || response.data || [];
  }

  // Received products not reviewed yet; empty when signed out or on error.
  static async getPending(): Promise<PendingReview[]> {
    try {
      // The Api layer unwraps the { data } envelope.
      const response = await Api.get(REVIEW_API.GET_PENDING);
      return Array.isArray(response.data) ? response.data : response.data?.data || [];
    } catch (error) {
      return [];
    }
  }

  // The customer's own reviews; empty when signed out or on error.
  static async getMine(): Promise<MyReview[]> {
    try {
      const response = await Api.get(REVIEW_API.GET_MINE);
      return Array.isArray(response.data) ? response.data : response.data?.data || [];
    } catch (error) {
      return [];
    }
  }

  // The points the review earned (and the new balance), or null when the review was refused.
  static async createReview(input: ReviewInput): Promise<ReviewReward | null> {
    try {
      const response = await Api.post(REVIEW_API.CREATE_REVIEW, input);
      const reward = (response.data?.data ?? response.data)?.reward as ReviewReward | undefined;
      return reward ?? { points: 0, balance: 0 };
    } catch (error) {
      return null;
    }
  }
}
