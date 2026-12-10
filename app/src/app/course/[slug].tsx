import { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline, type Camera, type MapPressEvent, type LongPressEvent } from 'react-native-maps';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import { getCourse } from '../../course/courses';
import type { Hole, LatLon } from '../../course/types';
import { bearingDeg, distanceM, fmt, greenDistances, midpoint } from '../../geo/geo';
import { useGolferLocation } from '../../location/useGolferLocation';
import { useUnit } from '../../settings';
import { ScorePanel } from '../../components/ScorePanel';
import { clearScore, getActiveRound, getScores, saveScore, startRound, useActiveRound, useRound } from '../../db/rounds';
import { fmtToPar, summarise, type HoleScore } from '../../scoring/score';

const ON_COURSE_RADIUS_M = 2000; // further than this from the green → you're not playing this hole
const NEARBY_TEE_M = 25;

const toLL = (p: LatLon) => ({ latitude: p[0], longitude: p[1] });

/** Camera looking down the hole: tee at the bottom of the screen, green at the top. */
function holeCamera(hole: Hole): Camera {
  const span = distanceM(hole.tee, hole.greenCentre) + 80; // + room around tee and green
  const { height } = Dimensions.get('window');
  const lat = hole.greenCentre[0];
  return {
    center: toLL(midpoint(hole.tee, hole.greenCentre)),
    heading: bearingDeg(hole.tee, hole.greenCentre),
    pitch: 0,
    altitude: span * 1.6, // Apple Maps (iOS): eye height in metres
    zoom: Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180) * height) / (span * 1.4)), // Google Maps
  };
}

export default function HoleScreen() {
  useKeepAwake();
  const { slug, hole: holeParam } = useLocalSearchParams<{ slug: string; hole?: string }>();
  const course = getCourse(slug);
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const gps = useGolferLocation();
  const [unit, toggleUnit] = useUnit();

  const round = useActiveRound(course?.slug);
  const { scores } = useRound(round?.id ?? null);
  const sum = useMemo(() => (course && round ? summarise(course.holes, scores) : null), [course, round, scores]);

  const [holeIdx, setHoleIdx] = useState(() => {
    if (holeParam) return Math.max(0, Number(holeParam) - 1);
    // Resuming a round: start on the first hole without a score.
    const active = course && getActiveRound(course.slug);
    if (!course || !active) return 0;
    return Math.min(summarise(course.holes, getScores(active.id)).thru, course.holes.length - 1);
  });
  const [scoreOpen, setScoreOpen] = useState(false);
  const [testPos, setTestPos] = useState<LatLon | null>(null); // long-press "teleport" for testing at home
  const [target, setTarget] = useState<LatLon | null>(null); // tap-to-measure point

  const hole = course?.holes[holeIdx];

  useEffect(() => {
    if (hole) mapRef.current?.animateCamera(holeCamera(hole), { duration: 600 });
    setTarget(null);
  }, [hole]);

  // Where are we measuring from?
  const gpsOnHole = !!(gps.position && hole && distanceM(gps.position, hole.greenCentre) < ON_COURSE_RADIUS_M);
  const source: 'test' | 'gps' | 'tee' = testPos ? 'test' : gpsOnHole ? 'gps' : 'tee';
  const me: LatLon | null = hole ? (testPos ?? (gpsOnHole ? gps.position : null) ?? hole.tee) : null;

  const dist = useMemo(() => (hole && me ? greenDistances(me, hole.greenCentre, hole.green) : null), [hole, me]);

  // Standing on a different hole's tee? Offer to switch.
  const nearbyHole = useMemo(() => {
    if (!course || !hole || source === 'tee' || !me) return null;
    const h = course.holes.find((x) => x !== hole && distanceM(me, x.tee) < NEARBY_TEE_M);
    return h && distanceM(me, hole.tee) > NEARBY_TEE_M ? h : null;
  }, [course, hole, me, source]);

  if (!course || !hole || !dist || !me) {
    return (
      <View style={styles.center}>
        <Text>Course not found.</Text>
      </View>
    );
  }

  const goHole = (i: number) => setHoleIdx((i + course.holes.length) % course.holes.length);
  const holeScore = scores.find((x) => x.holeNumber === hole.number);
  const onScore = (sc: HoleScore) => saveScore((round ?? startRound(course.slug)).id, sc);
  const openCard = () => {
    const id = round?.id;
    if (id !== undefined) router.push({ pathname: '/round/[id]', params: { id: String(id), from: 'hole' } });
  };

  const onPress = (e: MapPressEvent) => {
    if ((e.nativeEvent as { action?: string }).action === 'marker-press') return;
    const c = e.nativeEvent.coordinate;
    setTarget([c.latitude, c.longitude]);
  };
  const onLongPress = (e: LongPressEvent) => {
    const c = e.nativeEvent.coordinate;
    setTestPos([c.latitude, c.longitude]);
    setTarget(null);
  };

  const statusText =
    source === 'test'
      ? 'Test position (long-press to move)'
      : source === 'gps'
        ? `GPS ±${Math.round(gps.accuracyM ?? 0)} m`
        : gps.status === 'denied'
          ? 'Location permission denied: measuring from tee'
          : gps.status === 'requesting' || gps.status === 'waiting'
            ? 'Finding GPS… measuring from tee'
            : 'Not on this hole: measuring from tee';

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        mapType="satellite"
        initialCamera={holeCamera(hole)}
        showsCompass={false}
        showsPointsOfInterests={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        onPress={onPress}
        onLongPress={onLongPress}
      >
        {course.features.bunker.map((r, i) => (
          <Polygon key={`b${i}`} coordinates={r.map(toLL)} strokeColor="rgba(255,236,170,0.8)" strokeWidth={1} fillColor="rgba(255,236,170,0.15)" />
        ))}
        {course.features.water.map((r, i) => (
          <Polygon key={`w${i}`} coordinates={r.map(toLL)} strokeColor="rgba(100,181,246,0.9)" strokeWidth={1} fillColor="rgba(100,181,246,0.15)" />
        ))}
        {hole.green && (
          <Polygon coordinates={hole.green.map(toLL)} strokeColor="#ffffff" strokeWidth={2} fillColor="rgba(255,255,255,0.12)" />
        )}
        <Polyline coordinates={hole.centreline.map(toLL)} strokeColor="rgba(255,255,255,0.8)" strokeWidth={2} lineDashPattern={[8, 8]} />

        {/* Pin (green centre) */}
        <Marker coordinate={toLL(hole.greenCentre)} anchor={{ x: 0.15, y: 1 }}>
          <View style={styles.flagWrap}>
            <View style={styles.flagPole} />
            <View style={styles.flag} />
          </View>
        </Marker>

        {/* Tap-to-measure */}
        {target && (
          <>
            <Polyline coordinates={[toLL(me), toLL(target), toLL(hole.greenCentre)]} strokeColor="#ffeb3b" strokeWidth={3} />
            <Marker coordinate={toLL(target)} anchor={{ x: 0.5, y: 0.5 }} onPress={() => setTarget(null)}>
              <View style={styles.targetDot} />
            </Marker>
            <Marker coordinate={toLL(midpoint(me, target))} anchor={{ x: 0.5, y: 0.5 }}>
              <Text style={styles.segLabel}>{fmt(distanceM(me, target), unit)}</Text>
            </Marker>
            <Marker coordinate={toLL(midpoint(target, hole.greenCentre))} anchor={{ x: 0.5, y: 0.5 }}>
              <Text style={styles.segLabel}>{fmt(distanceM(target, hole.greenCentre), unit)}</Text>
            </Marker>
          </>
        )}

        {/* You */}
        <Marker coordinate={toLL(me)} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.meDot, source === 'test' && { backgroundColor: '#ff7043' }, source === 'tee' && styles.teeDot]} />
        </Marker>
      </MapView>

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.headerBtn}>‹ Courses</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.holeNo}>Hole {hole.number}</Text>
          <Text style={styles.holeMeta}>
            Par {hole.par ?? '?'} · {fmt(hole.lengthM, unit)} {unit}
            {hole.handicap ? ` · HCP ${hole.handicap}` : ''}
          </Text>
          {sum && sum.holesPlayed > 0 && (
            <Pressable onPress={openCard} hitSlop={8}>
              <Text style={styles.roundLine}>
                {sum.holesPlayed === course.holes.length
                  ? `${sum.strokes} (${fmtToPar(sum.toPar)}) · Finish round ›`
                  : `${fmtToPar(sum.toPar)} thru ${sum.thru || sum.holesPlayed} · Card ›`}
              </Text>
            </Pressable>
          )}
        </View>
        <Pressable onPress={toggleUnit} hitSlop={12}>
          <Text style={styles.headerBtn}>{unit === 'm' ? 'Metres' : 'Yards'}</Text>
        </Pressable>
      </View>

      {/* Distances */}
      <View style={[styles.distCard, { top: insets.top + 70 }]}>
        <Text style={styles.distSmall}>{fmt(dist.back, unit)}</Text>
        <Text style={styles.distLabel}>BACK</Text>
        <Text style={styles.distBig}>{fmt(dist.centre, unit)}</Text>
        <Text style={styles.distLabel}>CENTRE</Text>
        <Text style={styles.distSmall}>{fmt(dist.front, unit)}</Text>
        <Text style={styles.distLabel}>FRONT</Text>
      </View>

      {nearbyHole && (
        <Pressable style={[styles.chip, { top: insets.top + 70 }]} onPress={() => goHole(nearbyHole.number - 1)}>
          <Text style={styles.chipText}>On hole {nearbyHole.number} tee? Switch →</Text>
        </Pressable>
      )}

      {/* Footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        <Text style={styles.status}>{statusText}</Text>
        {source === 'test' && (
          <Pressable onPress={() => setTestPos(null)}>
            <Text style={styles.link}>Use real GPS</Text>
          </Pressable>
        )}
        {scoreOpen && (
          <ScorePanel
            holeNumber={hole.number}
            par={hole.par}
            score={holeScore}
            onChange={onScore}
            onClear={() => round && clearScore(round.id, hole.number)}
          />
        )}
        <View style={styles.navRow}>
          <Pressable style={styles.navBtn} onPress={() => goHole(holeIdx - 1)}>
            <Text style={styles.navText}>‹ Prev</Text>
          </Pressable>
          <Pressable style={[styles.scoreBtn, scoreOpen && styles.scoreBtnOn]} onPress={() => setScoreOpen((o) => !o)}>
            <Text style={styles.scoreBtnText}>
              {holeScore ? `Score ${holeScore.strokes}` : 'Score'} {scoreOpen ? '▾' : '▴'}
            </Text>
          </Pressable>
          <Pressable style={styles.navBtn} onPress={() => goHole(holeIdx + 1)}>
            <Text style={styles.navText}>Next ›</Text>
          </Pressable>
        </View>
        <Text style={styles.attrib}>Tap map to measure · {course.source}</Text>
      </View>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } };

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    position: 'absolute', left: 0, right: 0, top: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingBottom: 8, backgroundColor: 'rgba(0,0,0,0.55)',
  },
  headerBtn: { color: '#fff', fontSize: 15, fontWeight: '500' },
  holeNo: { color: '#fff', fontSize: 20, fontWeight: '700' },
  holeMeta: { color: '#ddd', fontSize: 13 },
  distCard: {
    position: 'absolute', right: 12, alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16, ...shadow,
  },
  distBig: { color: '#fff', fontSize: 44, fontWeight: '800', lineHeight: 48, marginTop: 4 },
  distSmall: { color: '#fff', fontSize: 20, fontWeight: '600', marginTop: 4 },
  distLabel: { color: '#bbb', fontSize: 10, letterSpacing: 1 },
  chip: { position: 'absolute', left: 12, backgroundColor: '#ffeb3b', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, ...shadow },
  chipText: { fontWeight: '600' },
  footer: {
    position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)', paddingTop: 8, paddingHorizontal: 12,
  },
  status: { color: '#eee', fontSize: 13 },
  link: { color: '#90caf9', fontSize: 13, marginTop: 4, fontWeight: '600' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 8 },
  navBtn: { backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 18 },
  navText: { fontSize: 16, fontWeight: '600' },
  scoreBtn: { backgroundColor: '#2e7d32', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 18 },
  scoreBtnOn: { backgroundColor: '#1b5e20' },
  scoreBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  roundLine: { color: '#a5d6a7', fontSize: 13, fontWeight: '600', marginTop: 2 },
  attrib: { color: '#aaa', fontSize: 10, marginTop: 6 },
  meDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#2196f3', borderWidth: 3, borderColor: '#fff', ...shadow },
  teeDot: { backgroundColor: '#9e9e9e' },
  targetDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#ffeb3b', borderWidth: 2, borderColor: '#000' },
  segLabel: {
    color: '#000', backgroundColor: '#ffeb3b', fontWeight: '700', fontSize: 13,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden',
  },
  flagWrap: { width: 22, height: 30 },
  flagPole: { position: 'absolute', left: 2, top: 0, width: 2, height: 30, backgroundColor: '#fff' },
  flag: { position: 'absolute', left: 4, top: 0, width: 16, height: 11, backgroundColor: '#e53935' },
});
