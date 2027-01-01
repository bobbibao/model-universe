import type { ReactNode } from 'react';
import { type IProductImageProps, ProductImage } from './product-image';

export interface IProductStageProps extends IProductImageProps {
  readonly children?: ReactNode;
}

// Actual photographs, presented flat without simulated depth or pointer-driven angles.
export const ProductStage = ({ src, alt, className = '', sizes, priority, children }: IProductStageProps) => (
  <div className={`product-stage ${className}`}>
    <div className="product-stage-photo">
      <ProductImage src={src} alt={alt} priority={priority} sizes={sizes} className="object-contain" />
    </div>
    {children}
  </div>
);
