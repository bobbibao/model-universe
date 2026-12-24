import { jsonLd } from './json-ld';

export interface IJsonLdScriptProps {
  readonly data: unknown;
}

export const JsonLdScript = ({ data }: IJsonLdScriptProps) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
);
