import { z } from 'zod';
import type { IFacebookPage, IPagePost, IPostTotals } from '../../application/posts/ports/facebook-page.interface.js';
import { PlatformError } from '../../domain/shared/platform.error.js';
import { JsonHttpClient } from '../json-http.client.js';
import { explainGraphError, GRAPH_URL } from './graph-error.js';

export interface IFacebookPageOptions {
  readonly pageId: string;
  readonly accessToken: string;
  /** Such as `v24.0`. */
  readonly version: string;
  /** Another server, for tests. */
  readonly baseUrl?: string | undefined;
}

const METRICS = {
  impressions: 'post_media_view',
  reach: 'post_total_media_view_unique',
  clicks: 'post_clicks',
} as const;

const createdSchema = z.object({ id: z.string() });
const photoSchema = createdSchema.extend({ post_id: z.string().optional() });
const count = z.number().catch(0);
const summary = z
  .object({ summary: z.object({ total_count: count }) })
  .transform((found) => found.summary.total_count)
  .catch(0);
const totalsSchema = z.object({
  reactions: summary,
  comments: summary,
  shares: z
    .object({ count })
    .transform((found) => found.count)
    .catch(0),
  insights: z
    .object({ data: z.array(z.object({ name: z.string(), values: z.array(z.object({ value: count })) })) })
    .transform(({ data }) => new Map(data.map(({ name, values }) => [name, values[0]?.value ?? 0])))
    .catch(new Map<string, number>()),
});

const withLink = ({ message, link }: IPagePost) => (link === null ? message : `${message}\n${link}`);

/** The Page through the Graph API. A post with photos carries its link in the text. */
export class FacebookGraphPage implements IFacebookPage {
  readonly mode = 'live';
  private readonly http: JsonHttpClient;

  constructor(private readonly options: IFacebookPageOptions) {
    this.http = new JsonHttpClient({
      platform: 'Facebook',
      baseUrl: `${options.baseUrl ?? GRAPH_URL}/${options.version}`,
      headers: () => Promise.resolve({ Authorization: `Bearer ${options.accessToken}` }),
      explain: explainGraphError,
    });
  }

  publish(post: IPagePost): Promise<string> {
    const [imageUrl, ...others] = post.imageUrls;
    if (imageUrl === undefined) return this.publishText(post);
    return others.length ? this.publishAlbum(post) : this.publishPhoto(post, imageUrl);
  }

  async remove(externalId: string): Promise<void> {
    await this.http.send(`/${externalId}`, { method: 'DELETE' });
  }

  async readTotals(externalId: string): Promise<IPostTotals> {
    const { reactions, comments, shares, insights } = totalsSchema.parse(
      await this.http.send(`/${externalId}`, {
        query: {
          fields:
            'reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares,' +
            `insights.metric(${Object.values(METRICS).join(',')})`,
        },
      }),
    );
    return {
      impressions: insights.get(METRICS.impressions) ?? 0,
      reach: insights.get(METRICS.reach) ?? 0,
      clicks: insights.get(METRICS.clicks) ?? 0,
      engagements: reactions + comments + shares,
    };
  }

  private async publishText(post: IPagePost): Promise<string> {
    const { message, link } = post;
    return this.post('feed', { message, ...(link !== null && { link }), ...schedule(post) });
  }

  private async publishPhoto(post: IPagePost, url: string): Promise<string> {
    const body = { url, caption: withLink(post), ...schedule(post) };
    const { id, post_id: postId } = photoSchema.parse(await this.send('photos', body));
    return postId ?? id;
  }

  /** The photos go up unseen first; when one fails, there is no post, and the others are deleted. */
  private async publishAlbum(post: IPagePost): Promise<string> {
    const planned = post.scheduledAt ? { ...schedule(post), unpublished_content_type: 'SCHEDULED' } : {};
    const photoIds: string[] = [];
    try {
      for (const url of post.imageUrls)
        photoIds.push(await this.post('photos', { url, temporary: true, ...planned, published: false }));
    } catch (error) {
      await this.discard(photoIds);
      throw new PlatformError('Facebook', 'a photo was not accepted.', { isRefused: true, cause: error });
    }
    try {
      return await this.post('feed', {
        message: withLink(post),
        attached_media: photoIds.map((id) => ({ media_fbid: id })),
        ...planned,
      });
    } catch (error) {
      if (error instanceof PlatformError && error.isRefused) await this.discard(photoIds);
      throw error;
    }
  }

  private async discard(photoIds: readonly string[]): Promise<void> {
    await Promise.allSettled(photoIds.map((id) => this.remove(id)));
  }

  private async post(edge: 'feed' | 'photos', body: object): Promise<string> {
    return createdSchema.parse(await this.send(edge, body)).id;
  }

  private send(edge: 'feed' | 'photos', body: object): Promise<unknown> {
    return this.http.send(`/${this.options.pageId}/${edge}`, { method: 'POST', body });
  }
}

const schedule = ({ scheduledAt }: IPagePost): object =>
  scheduledAt ? { published: false, scheduled_publish_time: Math.floor(scheduledAt.getTime() / 1000) } : {};
