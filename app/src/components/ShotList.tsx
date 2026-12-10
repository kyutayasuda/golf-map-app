import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LiePicker, ShapePicker } from './LieShapePickers';
import type { Club } from '../db/clubs';
import { fmt } from '../geo/geo';
import {
  LIE_LABEL, RESULT_LABEL, SHAPE_LABEL, SIDE_SLOPE_LABEL, SLOPE_LABEL, TARGET_SOURCE_LABEL, shotMetrics,
  type Lie, type Shot, type ShotResult, type ShotShape, type StartLie,
} from '../shots/shots';
import type { Unit } from '../settings';

interface Props {
  shots: Shot[];
  clubs: Map<number, Club>;
  unit: Unit;
  onChangeClub: (shot: Shot) => void;
  onResult: (shot: Shot, r: ShotResult) => void;
  onDelete: (shot: Shot) => void;
  onLie: (shot: Shot, lie: StartLie) => void;
  onShape: (shot: Shot, shape: ShotShape | null) => void;
  onPlan: (shot: Shot, shape: ShotShape | null) => void;
  /** Tap the map to mark where this shot finished. */
  onMarkEnd: (shot: Shot) => void;
  /** Lie detected from the map at a shot's start (marked • in the lie picker). */
  detectedLie: (shot: Shot) => Lie;
}

const RESULTS: ShotResult[] = ['normal', 'penalty', 'ob', 'lost'];

/** Shots on the current hole, with club / result / delete actions. Positions are edited by dragging on the map. */
export function ShotList({ shots, clubs, unit, onChangeClub, onResult, onDelete, onLie, onShape, onPlan, onMarkEnd, detectedLie }: Props) {
  const [openId, setOpenId] = useState<number | null>(null);
  if (shots.length === 0) {
    return <Text style={styles.empty}>No shots on this hole yet. Stand at your ball and tap Hit.</Text>;
  }
  return (
    <ScrollView style={{ maxHeight: 280, alignSelf: 'stretch' }} contentContainerStyle={{ paddingVertical: 6, gap: 8 }}>
      {shots.map((s) => {
        const m = shotMetrics(s);
        const club = s.clubId !== null ? clubs.get(s.clubId) : undefined;
        const off = m && Math.abs(m.offlineM) >= 1 ? `${fmt(Math.abs(m.offlineM), unit)} ${unit} ${m.offlineM > 0 ? 'right' : 'left'}` : m ? 'on line' : '';
        return (
          <View key={s.id} style={styles.row}>
            <View style={styles.top}>
              <Text style={styles.seq}>{s.seq}</Text>
              <Pressable onPress={() => onChangeClub(s)} hitSlop={6}>
                <Text style={styles.club}>{club?.name ?? 'No club'} ▾</Text>
              </Pressable>
              <Text style={styles.dist}>{m ? `${fmt(m.distanceM, unit)} ${unit}` : s.result === 'ob' || s.result === 'lost' ? '' : 'in play'}</Text>
              <Pressable
                hitSlop={8}
                onPress={() =>
                  Alert.alert(`Delete shot ${s.seq}?`, 'The shots either side are joined up again.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => onDelete(s) },
                  ])
                }
              >
                <Text style={styles.del}>✕</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => setOpenId(openId === s.id ? null : s.id)} hitSlop={4}>
              <Text style={styles.detail}>
                {LIE_LABEL[s.startLie]}
                {s.startSlope && s.startSlope !== 'level' ? ` (${SLOPE_LABEL[s.startSlope].toLowerCase()})` : ''}
                {s.startSideSlope && s.startSideSlope !== 'level' ? ` (${SIDE_SLOPE_LABEL[s.startSideSlope].toLowerCase()})` : ''}
                {s.endLie ? ` → ${LIE_LABEL[s.endLie]}` : ''}
                {off ? ` · ${off}` : ''}
                {s.intendedShape || s.shape
                  ? ` · ${s.intendedShape ? `planned ${SHAPE_LABEL[s.intendedShape].toLowerCase()}` : ''}${s.intendedShape && s.shape ? ', ' : ''}${s.shape ? `hit ${SHAPE_LABEL[s.shape].toLowerCase()}` : ''}`
                  : ''}
              </Text>
              <Text style={styles.more}>
                Aimed at {TARGET_SOURCE_LABEL[s.targetSource]} · {openId === s.id ? 'hide details ▾' : 'lie & shape ▸'}
              </Text>
            </Pressable>
            {openId === s.id && (
              <View style={styles.editor}>
                <LiePicker
                  value={{ surface: s.startLie, slope: s.startSlope, sideSlope: s.startSideSlope }}
                  detected={detectedLie(s)}
                  onChange={(v) => onLie(s, v)}
                />
                <ShapePicker label="PLANNED SHAPE" value={s.intendedShape} onChange={(v) => onPlan(s, v)} />
                <ShapePicker label="ACTUAL SHAPE" value={s.shape} onChange={(v) => onShape(s, v)} />
              </View>
            )}
            <View style={styles.results}>
              {RESULTS.map((r) => (
                <Pressable key={r} style={[styles.res, s.result === r && (r === 'normal' ? styles.resOk : styles.resBad)]} onPress={() => onResult(s, r)}>
                  <Text style={[styles.resText, s.result === r && { color: '#fff' }]}>{RESULT_LABEL[r]}</Text>
                </Pressable>
              ))}
              <Pressable style={styles.res} onPress={() => onMarkEnd(s)}>
                <Text style={[styles.resText, { color: '#90caf9' }]}>● Finish</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      <Text style={styles.hint}>
        Drag a numbered dot to fix where a shot was hit from, ⊕ to fix where you aimed. "● Finish" marks where a shot ended up
        (e.g. in the water before a drop).
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  empty: { color: '#ddd', fontSize: 14, paddingVertical: 12, textAlign: 'center' },
  row: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10, padding: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seq: { color: '#000', backgroundColor: '#fff', width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, fontWeight: '800', overflow: 'hidden' },
  club: { color: '#fff', fontSize: 16, fontWeight: '700' },
  dist: { color: '#fff', fontSize: 16, fontWeight: '600', marginLeft: 'auto' },
  del: { color: '#ef9a9a', fontSize: 18, fontWeight: '700', paddingLeft: 6 },
  detail: { color: '#ccc', fontSize: 13, marginTop: 4, marginLeft: 32 },
  more: { color: '#90caf9', fontSize: 12, marginTop: 2, marginLeft: 32 },
  editor: { marginTop: 8, marginLeft: 32 },
  results: { flexDirection: 'row', gap: 6, marginTop: 6, marginLeft: 32 },
  res: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  resOk: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  resBad: { backgroundColor: '#c62828', borderColor: '#c62828' },
  resText: { color: '#ddd', fontSize: 12, fontWeight: '600' },
  hint: { color: '#aaa', fontSize: 11, textAlign: 'center' },
});
