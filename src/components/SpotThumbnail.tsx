import { useEffect, useRef, useState } from 'react';
import type { Spot } from '../types';
import { getCachedLeadPhoto, resolveSpotGallery } from '../utils/photos';
import { CategoryIcon } from './CategoryIcon';

interface SpotThumbnailProps {
  spot: Spot;
  className?: string;
}

export function SpotThumbnail({ spot, className = 'h-16 w-16' }: SpotThumbnailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => getCachedLeadPhoto(spot));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const cached = getCachedLeadPhoto(spot);
    if (cached) {
      setPhotoUrl(cached);
      setFailed(false);
      return;
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        observer.disconnect();
        resolveSpotGallery(spot).then((gal) => {
          if (active && gal.photos[0]) {
            setPhotoUrl(gal.photos[0]);
            setFailed(false);
          }
        });
      },
      { rootMargin: '180px' }
    );

    observer.observe(el);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [spot]);

  return (
    <div
      ref={containerRef}
      className={`relative shrink-0 overflow-hidden rounded-lg border border-[#E5E1D8] bg-[#EFECE5] ${className}`}
    >
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={spot.name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[#A09A8E]">
          <CategoryIcon category={spot.category} className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
