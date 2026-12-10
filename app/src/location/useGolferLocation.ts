import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import type { LatLon } from '../course/types';

export type GpsStatus = 'requesting' | 'denied' | 'waiting' | 'ok' | 'error';

export interface GolferLocation {
  status: GpsStatus;
  position: LatLon | null;
  accuracyM: number | null;
}

/** Live foreground GPS position (high accuracy, updates every ~1 m of movement). */
export function useGolferLocation(): GolferLocation {
  const [state, setState] = useState<GolferLocation>({ status: 'requesting', position: null, accuracyM: null });

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (status !== 'granted') {
          setState({ status: 'denied', position: null, accuracyM: null });
          return;
        }
        setState((s) => ({ ...s, status: 'waiting' }));
        const s = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1 },
          (loc) =>
            setState({
              status: 'ok',
              position: [loc.coords.latitude, loc.coords.longitude],
              accuracyM: loc.coords.accuracy ?? null,
            }),
          () => setState((prev) => ({ ...prev, status: 'error' })),
        );
        if (cancelled) s.remove();
        else sub = s;
      } catch {
        if (!cancelled) setState((prev) => ({ ...prev, status: 'error' }));
      }
    })();

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);

  return state;
}
