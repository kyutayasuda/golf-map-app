import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Club } from '../db/clubs';
import { fmt } from '../geo/geo';
import { POOR_ACCURACY_M } from '../shots/shots';
import type { Unit } from '../settings';

interface Props {
  title: string;
  clubs: Club[];
  suggestedId: number | null;
  selectedId?: number | null;
  /** Distance to the aim point, shown in the header. */
  toTargetM?: number;
  /** What the shot is aimed at, e.g. "the green" (shown with a hint that tapping the map changes it). */
  aimText?: string;
  /** Hide the picker so the golfer can tap their aim on the map. */
  onSetAim?: () => void;
  /** Mark on the map where the previous shot finished. */
  markLast?: { label: string; onPress: () => void };
  /** Extra controls above the clubs (lie, last shot's shape). */
  children?: ReactNode;
  /** GPS accuracy in metres when the shot is from GPS (null for a test position or the tee). */
  accuracyM?: number | null;
  unit: Unit;
  onPick: (club: Club) => void;
  onCancel: () => void;
  /** Shown when the last shot is still open: end it on the green instead of hitting again. */
  onGreen?: () => void;
}

/** One tap on a club records the shot (or changes the club of an existing one). */
export function ClubPicker(p: Props) {
  const poor = p.accuracyM != null && p.accuracyM > POOR_ACCURACY_M;
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{p.title}</Text>
          {p.aimText && (
            <Text style={styles.sub}>
              Aim: {p.aimText}
              {p.toTargetM !== undefined ? ` · ${fmt(p.toTargetM, p.unit)} ${p.unit}` : ''}
            </Text>
          )}

        </View>
        <Pressable onPress={p.onCancel} hitSlop={10}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>
      {(p.onSetAim || p.markLast) && (
        <View style={styles.mapBtns}>
          {p.markLast && (
            <Pressable style={styles.aimBtn} onPress={p.markLast.onPress}>
              <Text style={styles.aimBtnText}>● {p.markLast.label}</Text>
            </Pressable>
          )}
          {p.onSetAim && (
            <Pressable style={styles.aimBtn} onPress={p.onSetAim}>
              <Text style={styles.aimBtnText}>⊕ Set aim on map</Text>
            </Pressable>
          )}
        </View>
      )}

      <ScrollView style={{ maxHeight: 340 }} keyboardShouldPersistTaps="handled">
      {poor && (
        <Text style={styles.warn}>
          GPS is only accurate to ±{Math.round(p.accuracyM!)} m. Wait a few seconds for a better fix, or pick a club to save anyway.
        </Text>
      )}

      {p.onGreen && (
        <Pressable style={styles.greenBtn} onPress={p.onGreen}>
          <Text style={styles.greenText}>On the green → enter putts</Text>
        </Pressable>
      )}

      {p.children}

      <View style={styles.grid}>
        {p.clubs.map((c) => {
          const sug = c.id === p.suggestedId;
          const sel = c.id === p.selectedId;
          return (
            <Pressable key={c.id} style={[styles.club, sug && styles.clubSug, sel && styles.clubSel]} onPress={() => p.onPick(c)}>
              <Text style={[styles.clubText, (sug || sel) && { color: '#fff' }]} numberOfLines={1}>
                {c.name}
              </Text>
            </Pressable>
          );
        })}
        {p.clubs.length === 0 && <Text style={styles.sub}>No clubs switched on. Set up your bag from the course list.</Text>}
      </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', paddingVertical: 6 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  title: { color: '#fff', fontSize: 16, fontWeight: '700' },
  sub: { color: '#ccc', fontSize: 13, marginTop: 1 },
  mapBtns: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  aimBtn: { flex: 1, borderWidth: 1, borderColor: '#90caf9', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
  aimBtnText: { color: '#90caf9', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  cancel: { color: '#90caf9', fontSize: 15, fontWeight: '600' },
  warn: { color: '#000', backgroundColor: '#ffb300', borderRadius: 8, padding: 8, fontSize: 13, marginBottom: 8, overflow: 'hidden' },
  greenBtn: { backgroundColor: '#fff', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginBottom: 8 },
  greenText: { fontSize: 15, fontWeight: '700', color: '#2e7d32' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  club: { width: '23.5%', backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  clubSug: { backgroundColor: '#2e7d32' },
  clubSel: { backgroundColor: '#1565c0' },
  clubText: { fontSize: 14, fontWeight: '700', color: '#000' },
});
