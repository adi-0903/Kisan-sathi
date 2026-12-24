export interface WeatherQuery {
  lat?: number;
  lon?: number;
  city?: string;
  state?: string;
}

const GEO_CACHE_KEY = 'ks_geo_coords';
const GEO_TTL_MS = 15 * 60 * 1000;

/**
 * Resolves the user's real location via browser GPS (cached 15m in sessionStorage),
 * falling back to their saved profile city/district/state.
 */
export async function resolveUserWeatherQuery(profile?: {
  city?: string;
  district?: string;
  state?: string;
}): Promise<WeatherQuery> {
  try {
    const raw = sessionStorage.getItem(GEO_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { lat: number; lon: number; ts: number };
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon) && Date.now() - parsed.ts < GEO_TTL_MS) {
        return { lat: parsed.lat, lon: parsed.lon };
      }
    }
  } catch {}

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 5000,
          maximumAge: GEO_TTL_MS,
        });
      });
      const coords = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
      };
      try {
        sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify({ ...coords, ts: Date.now() }));
      } catch {}
      return coords;
    } catch {
      // User denied GPS or timed out — fall through to profile city/state
    }
  }

  const city = profile?.district || profile?.city || '';
  const state = profile?.state || '';
  if (city || state) {
    return { city, state };
  }
  return {};
}
