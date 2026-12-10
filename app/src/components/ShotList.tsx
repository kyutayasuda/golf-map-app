import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Club } from '../db/clubs';
import { fmt } from '../geo/geo';
import { LIE_LABEL, RESULT_LABEL, shotMetrics, type Shot, type ShotResult } from '../shots/shots';
import type { Unit } from '../settings';

interface Props {
  shots: Shot[];
  clubs: Map<number, Club>;
  unit: Unit;
  onChangeClub: (shot: Shot) => void;
  onResult: (shot: Shot, r: ShotResult) => void;
  onDelete: (shot: Shot) => void;
}

const RESULTS: ShotResult[] = ['normal', 'penalty', 'ob', 'lost'];

/** Shots on the current hole, with club / result / delete actions. Positions are edited by dragging on the map. */
export function ShotList({ shots, clubs, unit, onChangeClub, onResult, onDelete }: Props) {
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
            <Text style={styles.detail}>
              {LIE_LABEL[s.startLie]}
              {s.endLie ? ` → ${LIE_LABEL[s.endLie]}` : ''}
              {off ? ` · ${off}` : ''}
            </Text>
            <View style={styles.results}>
              {RESULTS.map((r) => (
                <Pressable key={r} style={[styles.res, s.result === r && (r === 'normal' ? styles.resOk : styles.resBad)]} onPress={() => onResult(s, r)}>
                  <Text style={[styles.resText, s.result === r && { color: '#fff' }]}>{RESULT_LABEL[r]}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
      <Text style={styles.hint}>Drag a shot's dot on the map to fix where it was hit from.</Text>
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
  results: { flexDirection: 'row', gap: 6, marginTop: 6, marginLeft: 32 },
  res: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  resOk: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  resBad: { backgroundColor: '#c62828', borderColor: '#c62828' },
  resText: { color: '#ddd', fontSize: 12, fontWeight: '600' },
  hint: { color: '#aaa', fontSize: 11, textAlign: 'center' },
});
