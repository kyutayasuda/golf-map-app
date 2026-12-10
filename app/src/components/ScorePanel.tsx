import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isGir, normalise, type Fairway, type HoleScore } from '../scoring/score';

interface Props {
  holeNumber: number;
  par: number | null;
  score: HoleScore | undefined;
  onChange: (s: HoleScore) => void;
  onClear: () => void;
  theme?: 'dark' | 'light';
  /** When set, the total comes from tracked shots: SCORE is read-only and this note explains it. */
  strokesNote?: string;
}

/** Steppers for strokes / putts / penalties, plus fairway result on par 4s and 5s. */
export function ScorePanel({ holeNumber, par, score, onChange, onClear, theme = 'dark', strokesNote }: Props) {
  const c = theme === 'dark' ? dark : light;
  // First touch on an unscored hole starts from par (or 4 when par is unknown): tapping − or + on
  // SCORE then just records par, which is the most likely score.
  const base: HoleScore = score ?? { holeNumber, strokes: par ?? 4, putts: null, penalties: 0, fairway: null };
  const set = (patch: Partial<HoleScore>) => onChange(normalise({ ...base, ...patch }));

  const gir = score ? isGir(score.strokes, score.putts, par) : null;
  const showFairway = par !== null && par >= 4;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Stepper
          label="SCORE"
          value={score ? String(score.strokes) : '–'}
          big
          c={c}
          locked={!!strokesNote}
          onMinus={() => set({ strokes: score ? base.strokes - 1 : base.strokes })}
          onPlus={() => set({ strokes: score ? base.strokes + 1 : base.strokes })}        />
        <Stepper
          label="PUTTS"
          value={base.putts === null ? '–' : String(base.putts)}
          c={c}
          onMinus={() => set({ putts: Math.max(0, (base.putts ?? 1) - 1) })}
          onPlus={() => set({ putts: (base.putts ?? 0) + 1 })}
        />
        <Stepper
          label="PENALTIES"
          value={String(base.penalties)}
          c={c}
          onMinus={() => set({ penalties: base.penalties - 1 })}
          onPlus={() => set({ penalties: base.penalties + 1 })}
        />
      </View>

      {strokesNote && <Text style={[styles.note, { color: c.dim }]}>{strokesNote}</Text>}

      <View style={[styles.row, { marginTop: 10, alignItems: 'center' }]}>
        {showFairway ? (
          <View style={styles.segment}>
            {(['left', 'hit', 'right'] as Fairway[]).map((f) => {
              const on = base.fairway === f && !!score;
              return (
                <Pressable
                  key={f}
                  style={[styles.segBtn, { borderColor: c.border }, on && { backgroundColor: f === 'hit' ? '#2e7d32' : '#c62828' }]}
                  onPress={() => set({ fairway: on ? null : f })}
                >
                  <Text style={[styles.segText, { color: on ? '#fff' : c.text }]}>
                    {f === 'left' ? '← Left' : f === 'hit' ? 'Fairway' : 'Right →'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={{ alignItems: 'flex-end', minWidth: 64 }}>
          {gir !== null && <Text style={[styles.gir, { color: gir ? '#66bb6a' : c.dim }]}>{gir ? 'GIR ✓' : 'No GIR'}</Text>}
          {score && !strokesNote && (
            <Pressable onPress={onClear} hitSlop={8}>
              <Text style={[styles.clear, { color: c.dim }]}>Clear</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

type Colors = typeof dark;

function Stepper(p: { label: string; value: string; big?: boolean; locked?: boolean; c: Colors; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <Text style={[styles.label, { color: p.c.dim }]}>{p.label}</Text>
      <View style={styles.stepRow}>
        <Pressable style={[styles.btn, { backgroundColor: p.c.btn }, p.locked && styles.hidden]} onPress={p.onMinus} disabled={p.locked} hitSlop={4}>
          <Text style={[styles.btnText, { color: p.c.btnText }]}>−</Text>
        </Pressable>
        <Text style={[styles.value, { color: p.c.text }, p.big && styles.valueBig]}>{p.value}</Text>
        <Pressable style={[styles.btn, { backgroundColor: p.c.btn }, p.locked && styles.hidden]} onPress={p.onPlus} disabled={p.locked} hitSlop={4}>
          <Text style={[styles.btnText, { color: p.c.btnText }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const dark = { text: '#fff', dim: '#bbb', btn: 'rgba(255,255,255,0.9)', btnText: '#000', border: 'rgba(255,255,255,0.5)' };
const light = { text: '#111', dim: '#777', btn: '#e8eaed', btnText: '#000', border: '#ccc' };

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', paddingVertical: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  stepper: { alignItems: 'center', flex: 1 },
  label: { fontSize: 10, letterSpacing: 1, marginBottom: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center' },
  btn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 22, fontWeight: '600', lineHeight: 24 },
  value: { fontSize: 20, fontWeight: '700', minWidth: 34, textAlign: 'center' },
  valueBig: { fontSize: 28 },
  segment: { flexDirection: 'row', flex: 1, gap: 6 },
  segBtn: { flex: 1, borderWidth: 1, borderRadius: 8, paddingVertical: 7, alignItems: 'center' },
  segText: { fontSize: 13, fontWeight: '600' },
  gir: { fontSize: 13, fontWeight: '700' },
  hidden: { opacity: 0 },
  note: { fontSize: 12, textAlign: 'center', marginTop: 6 },
  clear: { fontSize: 12, marginTop: 4, textDecorationLine: 'underline' },
});
