import { useEffect, useState } from 'react';
import { Droplets } from 'lucide-react';
import { resolveBundledImageUrl } from '../data/catalog';
import { fetchProductPhoto } from '../services/db';

interface ProductPhotoProps {
  productId: string;
  productName: string;
  category: string;
  imageUrl: string;
  hasCustomPhoto: boolean;
  photoVersion: number;
  className?: string;
}

export function ProductPhoto({
  productId,
  productName,
  category,
  imageUrl,
  hasCustomPhoto,
  photoVersion,
  className = '',
}: ProductPhotoProps) {
  const safeImageUrl = resolveBundledImageUrl(imageUrl);
  const [resolvedSrc, setResolvedSrc] = useState<string>(hasCustomPhoto ? '' : safeImageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (hasCustomPhoto && photoVersion > 0) {
      fetchProductPhoto(productId, photoVersion)
        .then((dataUrl) => {
          if (!active) return;
          if (dataUrl) {
            setResolvedSrc(dataUrl);
          } else {
            setResolvedSrc(safeImageUrl);
          }
        })
        .catch(() => {
          if (active) setResolvedSrc(safeImageUrl);
        });
    } else {
      setResolvedSrc(safeImageUrl);
    }

    return () => {
      active = false;
    };
  }, [productId, safeImageUrl, hasCustomPhoto, photoVersion]);

  const isXiBiruEditorial =
    !resolvedSrc && productName.toLowerCase().includes('xibiru');

  if (!resolvedSrc || failed) {
    if (isXiBiruEditorial) {
      return (
        <div
          className={`w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#1B3F66] via-[#275A8C] to-[#132C4A] text-white ${className}`}
        >
          <Droplets className="w-9 h-9 text-sky-200 mb-3 opacity-90" strokeWidth={1.5} />
          <span className="font-display text-2xl font-semibold tracking-tight">XiBiru</span>
          <span className="text-xs text-sky-100/80 mt-1.5 tracking-wide">
            Minuman Segar Spesial
          </span>
        </div>
      );
    }

    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#F1EFEA] text-[#57534E] ${className}`}
      >
        <Droplets className="w-7 h-7 text-[#1F4E3D]/70 mb-2" strokeWidth={1.5} />
        <span className="font-display text-lg font-medium text-[#1C1917] leading-snug">
          {productName}
        </span>
        <span className="text-xs text-[#78716C] mt-1">{category}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={productName}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
