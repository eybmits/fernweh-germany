import type { RoadRouteData, Spot } from '../types';
import {
  buildGoogleMapsRouteUrl,
  computeRouteTotals,
  formatDurationMinutes,
  formatReviewCount,
} from './ranking';

export function buildShareableTripUrl(title: string, spotIds: string[]): string {
  const url = new URL(window.location.href);
  url.search = '';
  if (spotIds.length > 0) {
    url.searchParams.set('trip', spotIds.join(','));
    if (title.trim()) {
      url.searchParams.set('title', title.trim());
    }
  }
  return url.toString();
}

export function parseSharedTripFromUrl(): { title?: string; spotIds: string[] } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawTrip = params.get('trip');
    if (!rawTrip) return null;
    const spotIds = rawTrip
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (spotIds.length === 0) return null;
    const title = params.get('title')?.trim() || undefined;
    return { title, spotIds };
  } catch {
    return null;
  }
}

function escapeIcsText(text: string): string {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\n', '\\n');
}

function formatIcsLocalDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}00`
  );
}

/**
 * Generates and triggers download of an .ics calendar event for the planned Germany date roadtrip.
 */
export function downloadRoadtripIcs({
  title,
  stops,
  dateIso,
  roadRoute,
}: {
  title: string;
  stops: Spot[];
  dateIso: string; // YYYY-MM-DD
  roadRoute: RoadRouteData | null;
}) {
  if (stops.length === 0) return;

  const fallback = computeRouteTotals(stops);
  const totalDriveMin = roadRoute ? roadRoute.totalDriveMinutes : fallback.totalDriveMinutes;
  const totalKm = roadRoute ? roadRoute.totalDistanceKm : fallback.totalDistanceKm;
  const totalExploreMin = Math.round(fallback.totalVisitHours * 60);

  const [y, m, d] = dateIso.split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, 9, 30, 0);
  const totalMinutes = Math.min(13 * 60, Math.max(120, totalDriveMin + totalExploreMin));
  const end = new Date(start.getTime() + totalMinutes * 60 * 1000);

  const mapsUrl = buildGoogleMapsRouteUrl(stops);
  const descLines = [
    `${title} — ${stops.length} stops (~${totalKm} km · ${formatDurationMinutes(totalDriveMin)} driving)`,
    '',
    ...stops.map(
      (s, i) =>
        `${i + 1}. ${s.name} (${s.rating.toFixed(1)}★ · ${formatReviewCount(s.reviewCount)} reviews) — ${s.city} (~${s.durationHours}h)`
    ),
    '',
    `Google Maps Navigation: ${mapsUrl}`,
  ];

  const nowStamp = `${formatIcsLocalDateTime(new Date())}Z`;
  const uid = `fernweh-de-${Date.now()}@roadtrip.local`;
  const location = stops.map((s) => `${s.name} (${s.city})`).join(' → ');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fernweh DE//Germany Roadtrip & Date Atlas//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatIcsLocalDateTime(start)}`,
    `DTEND:${formatIcsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(`🗺️ ${title}`)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    `URL:${mapsUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  a.download = `${slug || 'germany-date-roadtrip'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}
