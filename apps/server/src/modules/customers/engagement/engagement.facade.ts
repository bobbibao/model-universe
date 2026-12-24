import { Injectable } from '@nestjs/common';
import type { ContactDto } from './contact.dto.js';
import { ContactsService } from './contacts.service.js';
import { RestocksService } from './restocks.service.js';
import type { ProductReviewsDto, ProductReviewsQueryDto, ReviewEligibilityDto } from './review.dto.js';
import { ReviewListsService } from './review-lists.service.js';
import { ReviewsService } from './reviews.service.js';
import type { WishlistDto } from './wishlist.dto.js';
import { WishlistService } from './wishlist.service.js';

/** What other modules and the worker may ask of engagement. */
@Injectable()
export class EngagementFacade {
  constructor(
    private readonly restocks: RestocksService,
    private readonly reviews: ReviewsService,
    private readonly reviewLists: ReviewListsService,
    private readonly wishlist: WishlistService,
    private readonly contacts: ContactsService,
  ) {}

  /** What everybody sees on the page of a product. */
  listReviews(productId: number, page: ProductReviewsQueryDto): Promise<ProductReviewsDto> {
    return this.reviewLists.listOfProduct(productId, page);
  }

  /** Whether this customer may review the product now, and why not. */
  reviewEligibility(userId: number, productId: number): Promise<ReviewEligibilityDto> {
    return this.reviews.eligibility(userId, productId);
  }

  listWishlist(userId: number): Promise<WishlistDto> {
    return this.wishlist.list(userId);
  }

  /** The latest messages from this email address in the contact form. */
  listMessagesFrom(email: string, limit: number): Promise<ContactDto[]> {
    return this.contacts.listFrom(email, limit);
  }

  /** Tells customers that the goods they waited for are back. */
  announceRestocks(): Promise<void> {
    return this.restocks.announce();
  }
}
