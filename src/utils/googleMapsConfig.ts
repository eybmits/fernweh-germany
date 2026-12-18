// Google Maps Platform runtime configuration
// Never hardcode API keys in source code — supply via VITE_GOOGLE_MAPS_API_KEY in .env
// or via session-scoped runtime entry for prototyping.

export const GOOGLE_MAPS_ATTRIBUTION_IDS = ['gmp_git_agentskills_v1'];

export const GOOGLE_MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';

export const MAPS_DEMO_KEY_URL =
  'https://mapsplatform.google.com/maps-demo-key?utm_campaign=gmp_git_agentskills_v1';

const SS_KEY = 'fernweh_gmp_session_key_v1';

export function getEnvGoogleMapsApiKey(): string {
  return ((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '').trim();
}

export function getSessionGoogleMapsApiKey(): string {
  try {
    return (sessionStorage.getItem(SS_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setSessionGoogleMapsApiKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) {
      sessionStorage.setItem(SS_KEY, clean);
    } else {
      sessionStorage.removeItem(SS_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getActiveGoogleMapsApiKey(): string {
  return getEnvGoogleMapsApiKey() || getSessionGoogleMapsApiKey();
}
