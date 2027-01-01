import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type LatestReviewsDto,
  type LatestReviewsQueryDto,
  latestReviewsQuerySchema,
  latestReviewsResponseSchema,
  type OwnReviewsDto,
  ownReviewsResponseSchema,
  type PendingReviewsDto,
  pendingReviewsResponseSchema,
  type PostedReviewDto,
  postedReviewResponseSchema,
  type PostReviewDto,
  postReviewSchema,
  type ProductReviewsDto,
  type ProductReviewsQueryDto,
  productReviewsQuerySchema,
  productReviewsResponseSchema,
  type ReviewEligibilityDto,
  reviewEligibilityResponseSchema,
} from '../dto/review.dto.js';
import { ReviewListsService } from '../services/review-lists.service.js';
import { ReviewsService } from '../services/reviews.service.js';

@ApiTags('reviews')
@Controller({ version: '1' })
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly lists: ReviewListsService,
  ) {}

  @Get('products/:productId/reviews')
  @Public()
  @ApiOperation({ summary: 'What customers wrote about a model, the latest first, and how many stars they gave' })
  @ApiOkResponse({ standardSchema: productReviewsResponseSchema })
  listOfProduct(
    @Param('productId', { schema: idSchema }) productId: number,
    @Query({ schema: productReviewsQuerySchema }) page: ProductReviewsQueryDto,
  ): Promise<ProductReviewsDto> {
    return this.lists.listOfProduct(productId, page);
  }

  @Get('reviews/latest')
  @Public()
  @ApiOperation({ summary: 'The latest good reviews of products on sale' })
  @ApiOkResponse({ standardSchema: latestReviewsResponseSchema })
  listLatest(@Query({ schema: latestReviewsQuerySchema }) { limit }: LatestReviewsQueryDto): Promise<LatestReviewsDto> {
    return this.lists.listLatest(limit);
  }

  @Get('reviews/pending')
  @SignedIn()
  @ApiOperation({ summary: 'What the customer received and can still review' })
  @ApiOkResponse({ standardSchema: pendingReviewsResponseSchema })
  listPending(@CurrentActor() { userId }: IActor): Promise<PendingReviewsDto> {
    return this.lists.listPending(userId);
  }

  @Get('reviews/mine')
  @SignedIn()
  @ApiOperation({ summary: 'The reviews of the customer, the latest first' })
  @ApiOkResponse({ standardSchema: ownReviewsResponseSchema })
  listOwn(@CurrentActor() { userId }: IActor): Promise<OwnReviewsDto> {
    return this.lists.listOwn(userId);
  }

  @Get('reviews/eligibility/:productId')
  @SignedIn()
  @ApiOperation({ summary: 'Whether the customer can review this product now' })
  @ApiOkResponse({ standardSchema: reviewEligibilityResponseSchema })
  eligibility(
    @Param('productId', { schema: idSchema }) productId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<ReviewEligibilityDto> {
    return this.reviews.eligibility(userId, productId);
  }

  @Post('reviews')
  @SignedIn()
  @ApiOperation({ summary: 'Review a received product; it earns points, more of them with a photo or a video' })
  @ApiCreatedResponse({ standardSchema: postedReviewResponseSchema })
  post(
    @Body({ schema: postReviewSchema }) review: PostReviewDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<PostedReviewDto> {
    return this.reviews.post(userId, review);
  }
}
