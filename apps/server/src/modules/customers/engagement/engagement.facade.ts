import { Injectable } from '@nestjs/common';
import { BehaviorService } from './services/behavior.service.js';
import type { ContactDto } from './dto/contact.dto.js';
import { ContactsService } from './services/contacts.service.js';
import { RestocksService } from './services/restocks.service.js';
import type {
  OwnReviewsDto,
  ProductReviewsDto,
  ProductReviewsQueryDto,
  ReviewEligibilityDto,
} from './dto/review.dto.js';
import { ReviewListsService } from './services/review-lists.service.js';
import { ReviewsService } from './services/reviews.service.js';
import type { WishlistDto } from './dto/wishlist.dto.js';
import { WishlistService } from './services/wishlist.service.js';

/** What other modules and the worker may ask of engagement. */
@Injectable()
export class EngagementFacade {
  constructor(
    private readonly behavior: BehaviorService,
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

  listOwnReviews(userId: number): Promise<OwnReviewsDto> {
    return this.reviewLists.listOwn(userId);
  }

  /** The names of the products this customer looked at, the latest first. */
  listViewedNames(userId: number, limit: number): Promise<string[]> {
    return this.behavior.listViewedNames(userId, limit);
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
