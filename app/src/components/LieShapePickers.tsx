import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  LIE_LABEL, PICKABLE_LIES, SHAPE_LABEL, SHAPES, SIDE_SLOPE_LABEL, SLOPE_LABEL,
  type Lie, type ShotShape, type SideSlope, type StartLie, type UpDown,
} from '../shots/shots';

const UPDOWN: UpDown[] = ['level', 'uphill', 'downhill'];
const SIDE: SideSlope[] = ['level', 'ball_above', 'ball_below'];
const SIDE_SHORT: Record<SideSlope, string> = { level: 'Level', ball_above: 'Above feet · toe up', ball_below: 'Below feet · toe down' };

function Chip({ label, on, onPress, sub }: { label: string; on: boolean; onPress: () => void; sub?: boolean }) {
  return (
    <Pressable style={[styles.chip, sub && styles.chipSub, on && styles.chipOn]} onPress={onPress} hitSlop={2}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Surface (detected one marked •) plus optional slopes. Slopes start collapsed so the common case
 * stays one tap; once opened, the choice is recorded (level included).
 */
export function LiePicker({ value, detected, onChange }: { value: StartLie; detected: Lie; onChange: (v: StartLie) => void }) {
  const [open, setOpen] = useState(value.slope !== null || value.sideSlope !== null);
  const slopeSummary =
    value.slope === null && value.sideSlope === null
      ? 'not recorded'
      : [value.slope && value.slope !== 'level' ? SLOPE_LABEL[value.slope] : null,
         value.sideSlope && value.sideSlope !== 'level' ? SIDE_SLOPE_LABEL[value.sideSlope] : null].filter(Boolean).join(', ') || 'level';
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>LIE</Text>
      <View style={styles.row}>
        {PICKABLE_LIES.map((l) => (
          <Chip key={l} label={`${LIE_LABEL[l]}${l === detected ? ' •' : ''}`} on={value.surface === l} onPress={() => onChange({ ...value, surface: l })} />
        ))}
      </View>
      <Pressable
        onPress={() => {
          if (!open && value.slope === null && value.sideSlope === null) onChange({ ...value, slope: 'level', sideSlope: 'level' });
          setOpen(!open);
        }}
        hitSlop={6}
      >
        <Text style={styles.toggle}>Slope: {slopeSummary} {open ? '▾' : '▸'}</Text>
      </Pressable>
      {open && (
        <>
          <View style={styles.row}>
            {UPDOWN.map((u) => (
              <Chip key={u} sub label={SLOPE_LABEL[u]} on={value.slope === u} onPress={() => onChange({ ...value, slope: u })} />
            ))}
          </View>
          <View style={[styles.row, { marginTop: 4 }]}>
            {SIDE.map((s) => (
              <Chip key={s} sub label={SIDE_SHORT[s]} on={value.sideSlope === s} onPress={() => onChange({ ...value, sideSlope: s })} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** Ball flight. Tapping the selected shape again clears it. */
export function ShapePicker({ label, value, onChange }: { label: string; value: ShotShape | null; onChange: (v: ShotShape | null) => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {SHAPES.map((s) => (
          <Chip key={s} label={SHAPE_LABEL[s]} on={value === s} onPress={() => onChange(value === s ? null : s)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', marginBottom: 8 },
  label: { color: '#bbb', fontSize: 10, letterSpacing: 1, marginBottom: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  chipSub: { paddingVertical: 4 },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  chipText: { color: '#eee', fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#000' },
  toggle: { color: '#90caf9', fontSize: 12, fontWeight: '600', marginTop: 6, marginBottom: 4 },
});
