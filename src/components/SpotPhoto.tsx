import { useEffect, useRef, useState } from 'react';
import type { Spot } from '../types';
import {
  getCardThumbUrl,
  resolveSpotGallery,
  STATIC_CATEGORY_THUMB_FALLBACKS,
  toFastThumbUrl,
} from '../utils/photos';
import { CategoryIcon } from './CategoryIcon';

interface SpotPhotoProps {
  spot: Spot;
  className?: string;
  eager?: boolean;
}

export function SpotPhoto({ spot, className = 'h-full w-full', eager = false }: SpotPhotoProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [url, setUrl] = useState<string | null>(() => getCardThumbUrl(spot));
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const direct = getCardThumbUrl(spot);
    if (direct) {
      setUrl((prev) => {
        if (prev !== direct) setLoaded(false);
        return direct;
      });
      setFailed(false);
      return;
    }

    let active = true;
    const load = () => {
      resolveSpotGallery(spot).then((gal) => {
        if (active && gal.photos[0]) {
          setLoaded(false);
          setUrl(toFastThumbUrl(gal.photos[0]));
          setFailed(false);
        }
      });
    };

    if (eager || typeof IntersectionObserver === 'undefined') {
      load();
      return () => {
        active = false;
      };
    }

    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        io.disconnect();
        load();
      },
      { rootMargin: '260px' }
    );
    io.observe(el);
    return () => {
      active = false;
      io.disconnect();
    };
  }, [spot, eager]);

  const fallback = STATIC_CATEGORY_THUMB_FALLBACKS[spot.category];

  return (
    <div ref={wrapRef} className={`relative overflow-hidden bg-[#E8E2D4] ${className}`}>
      {url && !failed ? (
        <img
          src={url}
          alt={spot.name}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (url !== fallback) {
              setLoaded(false);
              setUrl(fallback);
            } else {
              setFailed(true);
            }
          }}
          className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[#848B80]">
          <CategoryIcon category={spot.category} className="h-5 w-5" />
        </div>
      )}
    </div>
  );
}
