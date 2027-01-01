import { jsonLd } from './json-ld';

interface IJsonLdSchema {
  readonly '@context': string;
  readonly [property: string]: unknown;
}

export interface IJsonLdScriptProps {
  readonly data: readonly IJsonLdSchema[];
}

export const JsonLdScript = ({ data }: IJsonLdScriptProps) =>
  data.map((schema, index) => (
    <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
  ));
