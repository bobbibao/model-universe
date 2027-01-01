import { useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product/product-image';
import { Link } from '@/i18n/navigation';
import type { PartView } from '../utils/data';
import { partsWith } from '../utils/search';

/** Every model somebody tried the part on; one that fits only on a condition says which. */
export const PartModels = ({ part: { models, compatibilityNote } }: { readonly part: PartView }) => {
  const t = useTranslations('parts');
  return (
    <section className="product-story" aria-labelledby="part-models-title">
      <h2 id="part-models-title">{t('models')}</h2>
      {models.length === 0 ? <p>{t('fitsUnlisted')}</p> : null}
      <ul className="part-models">
        {models.map(({ code, name, brandName, series, modelVersion, scale, imageUrl, status, note }) => (
          <li key={code}>
            {imageUrl ? (
              <span className="part-model-photo">
                <ProductImage src={imageUrl} alt="" sizes="56px" />
              </span>
            ) : null}
            <div className="part-model-text">
              <Link href={partsWith({ model: [code] })}>{name}</Link>
              <span>{[brandName, series, modelVersion, scale].filter(Boolean).join(' · ')}</span>
              <span className={`part-model-status is-${status}`}>
                {t(status)}
                {note ? `: ${note}` : null}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {compatibilityNote ? <p>{compatibilityNote}</p> : null}
    </section>
  );
};
