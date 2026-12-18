import {
  Bath,
  Building2,
  Castle,
  Church,
  Compass,
  Cpu,
  Droplets,
  Flame,
  Gem,
  Landmark,
  Mountain,
  PawPrint,
  Sparkles,
  Target,
  Trees,
  Waves,
  Wine,
  Zap,
} from 'lucide-react';
import type { CategoryId } from '../types';

interface CategoryIconProps {
  category: CategoryId;
  className?: string;
}

export function CategoryIcon({ category, className = 'h-3.5 w-3.5' }: CategoryIconProps) {
  switch (category) {
    case 'castles':
      return <Castle className={className} />;
    case 'ruins':
      return <Landmark className={className} />;
    case 'lakes':
      return <Waves className={className} />;
    case 'old_towns':
      return <Building2 className={className} />;
    case 'scenic':
      return <Mountain className={className} />;
    case 'gorges':
      return <Droplets className={className} />;
    case 'caves_mines':
      return <Gem className={className} />;
    case 'wineries':
      return <Wine className={className} />;
    case 'theme_parks':
      return <Zap className={className} />;
    case 'tech_science':
      return <Cpu className={className} />;
    case 'archery':
      return <Target className={className} />;
    case 'exhibitions':
      return <Sparkles className={className} />;
    case 'gardens':
      return <Trees className={className} />;
    case 'wildlife':
      return <PawPrint className={className} />;
    case 'monasteries':
      return <Church className={className} />;
    case 'spas':
      return <Bath className={className} />;
    case 'roadtrip':
      return <Compass className={className} />;
    case 'unique_dining':
      return <Flame className={className} />;
  }
}
