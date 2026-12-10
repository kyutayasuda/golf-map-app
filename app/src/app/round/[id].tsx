import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScorePanel } from '../../components/ScorePanel';
import { getCourse } from '../../course/courses';
import type { Hole } from '../../course/types';
import { clearScore, deleteRound, finishRound, isInProgress, reopenRound, saveScore, useRound } from '../../db/rounds';
import { fmtToPar, isGir, summarise, type HoleScore } from '../../scoring/score';
import { fmtDate, SCORE_COLORS, scoreColor } from '../../scoring/format';
import { useRoundShots } from '../../db/shots';
import { derivedStrokes } from '../../shots/shots';

export default function ScorecardScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const roundId = Number(id);
  const { round, scores } = useRound(Number.isFinite(roundId) ? roundId : null);
  const course = round ? getCourse(round.courseSlug) : undefined;
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<number | null>(null);

  const byNo = useMemo(() => new Map(scores.map((s) => [s.holeNumber, s])), [scores]);
  const roundShots = useRoundShots(round?.id ?? null);
  const shotCount = (hole: number) => roundShots.filter((s) => s.holeNumber === hole).length;
  const sum = useMemo(() => (course ? summarise(course.holes, scores) : null), [course, scores]);

  if (!round || !course || !sum) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Scorecard' }} />
        <Text>Round not found.</Text>
      </View>
    );
  }

  const active = round.finishedAt === null;
  const front = course.holes.filter((h) => h.number <= 9);
  const back = course.holes.filter((h) => h.number > 9);
  const editHole = editing !== null ? course.holes.find((h) => h.number === editing) : undefined;

  const confirmDelete = () =>
    Alert.alert('Delete round?', 'This removes the round and all its scores.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { deleteRound(round.id); router.back(); } },
    ]);

  const confirmFinish = () => {
    const missing = course.holes.length - sum.holesPlayed;
    if (missing === 0) return finishRound(round.id);
    Alert.alert('Finish round?', `${missing} hole${missing === 1 ? ' has' : 's have'} no score.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Finish', onPress: () => finishRound(round.id) },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#f4f5f7' }}>
      <Stack.Screen options={{ title: 'Scorecard' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: editHole ? 240 : 24 }}>
        {/* Summary */}
        <View style={styles.card}>
          <Text style={styles.course}>{course.name}</Text>
          <Text style={styles.date}>
            {fmtDate(round.startedAt)}
            {active ? (isInProgress(round) ? ' · In progress' : ' · Unfinished') : ''}
          </Text>
          <View style={styles.bigRow}>
            <View style={styles.bigCell}>
              <Text style={styles.bigNum}>{sum.holesPlayed ? sum.strokes : '–'}</Text>
              <Text style={styles.bigLabel}>STROKES</Text>
            </View>
            <View style={styles.bigCell}>
              <Text style={styles.bigNum}>{sum.holesPlayed ? fmtToPar(sum.toPar) : '–'}</Text>
              <Text style={styles.bigLabel}>TO PAR</Text>
            </View>
            <View style={styles.bigCell}>
              <Text style={styles.bigNum}>{sum.holesPlayed}</Text>
              <Text style={styles.bigLabel}>HOLES</Text>
            </View>
          </View>
          <View style={styles.statsGrid}>
            <Stat label="Putts" value={sum.putts ? `${sum.putts} (${(sum.putts / sum.holesWithPutts).toFixed(1)}/hole)` : '–'} />
            <Stat label="Greens in reg." value={sum.girPossible ? `${sum.gir}/${sum.girPossible}` : '–'} />
            <Stat label="Fairways" value={sum.fairwaysPossible ? `${sum.fairwaysHit}/${sum.fairwaysPossible}` : '–'} />
            <Stat label="Penalties" value={String(sum.penalties)} />
          </View>
          {sum.holesPlayed > 0 && (
            <View style={styles.distRow}>
              <Dist n={sum.dist.eagleOrBetter} label="Eagle+" color={SCORE_COLORS.eagle} />
              <Dist n={sum.dist.birdie} label="Birdie" color={SCORE_COLORS.birdie} />
              <Dist n={sum.dist.par} label="Par" color="#9e9e9e" />
              <Dist n={sum.dist.bogey} label="Bogey" color={SCORE_COLORS.bogey} />
              <Dist n={sum.dist.doubleOrWorse} label="Double+" color={SCORE_COLORS.double} />
            </View>
          )}
        </View>

        {/* Card */}
        <View style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
          <HeaderRow />
          {front.map((h) => <HoleRow key={h.number} hole={h} score={byNo.get(h.number)} selected={editing === h.number} onPress={() => setEditing(editing === h.number ? null : h.number)} />)}
          {front.length > 0 && <TotalRow label="Out" strokes={sum.front.strokes} par={sum.front.par} played={sum.front.holesPlayed} />}
          {back.map((h) => <HoleRow key={h.number} hole={h} score={byNo.get(h.number)} selected={editing === h.number} onPress={() => setEditing(editing === h.number ? null : h.number)} />)}
          {back.length > 0 && <TotalRow label="In" strokes={sum.back.strokes} par={sum.back.par} played={sum.back.holesPlayed} />}
          <TotalRow label="Total" strokes={sum.strokes} par={sum.front.par + sum.back.par} played={sum.holesPlayed} strong />
        </View>
        <Text style={styles.hint}>Tap a hole to edit its score.</Text>

        {/* Actions */}
        <View style={{ gap: 10, marginTop: 8 }}>
          {active && isInProgress(round) && (
            <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => (from === 'hole' ? router.back() : router.push({ pathname: '/course/[slug]', params: { slug: course.slug } }))}>
              <Text style={[styles.btnText, { color: '#fff' }]}>Back to the course</Text>
            </Pressable>
          )}
          {active ? (
            <Pressable style={styles.btn} onPress={confirmFinish}>
              <Text style={styles.btnText}>Finish round</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.btn} onPress={() => reopenRound(round.id)}>
              <Text style={styles.btnText}>Reopen round</Text>
            </Pressable>
          )}
          <Pressable style={styles.btn} onPress={confirmDelete}>
            <Text style={[styles.btnText, { color: '#c62828' }]}>Delete round</Text>
          </Pressable>
        </View>
      </ScrollView>

      {editHole && (
        <View style={[styles.editor, { paddingBottom: insets.bottom + 8 }]}>
          <View style={styles.editorHead}>
            <Text style={styles.editorTitle}>Hole {editHole.number} · Par {editHole.par ?? '?'}</Text>
            <Pressable onPress={() => setEditing(null)} hitSlop={10}>
              <Text style={styles.done}>Done</Text>
            </Pressable>
          </View>
          <ScorePanel
            theme="light"
            holeNumber={editHole.number}
            par={editHole.par}
            score={byNo.get(editHole.number)}
            onChange={(s) => {
              const n = shotCount(editHole.number);
              saveScore(round.id, n ? { ...s, strokes: derivedStrokes(n, s.putts, s.penalties) } : s);
            }}
            strokesNote={shotCount(editHole.number) ? `From ${shotCount(editHole.number)} tracked shots + putts + penalties` : undefined}
            onClear={() => clearScore(round.id, editHole.number)}
          />
        </View>
      )}
    </View>
  );
}

const COLS = ['Hole', 'Par', 'Score', 'Putts', 'Pen', 'FW', 'GIR'];

function HeaderRow() {
  return (
    <View style={[styles.row, styles.headRow]}>
      {COLS.map((c) => <Text key={c} style={[styles.cell, styles.headCell]}>{c}</Text>)}
    </View>
  );
}

function HoleRow({ hole, score, selected, onPress }: { hole: Hole; score?: HoleScore; selected: boolean; onPress: () => void }) {
  const bg = score ? scoreColor(score.strokes, hole.par) : null;
  const gir = score ? isGir(score.strokes, score.putts, hole.par) : null;
  const fw = score?.fairway === 'hit' ? '✓' : score?.fairway === 'left' ? '←' : score?.fairway === 'right' ? '→' : '';
  return (
    <Pressable style={[styles.row, selected && { backgroundColor: '#e3f2fd' }]} onPress={onPress}>
      <Text style={[styles.cell, { fontWeight: '600' }]}>{hole.number}</Text>
      <Text style={[styles.cell, { color: '#666' }]}>{hole.par ?? '–'}</Text>
      <View style={styles.cellBox}>
        <Text style={[styles.scoreBadge, bg ? { backgroundColor: bg, color: '#fff' } : null]}>{score ? score.strokes : ''}</Text>
      </View>
      <Text style={styles.cell}>{score?.putts ?? ''}</Text>
      <Text style={styles.cell}>{score?.penalties ? score.penalties : ''}</Text>
      <Text style={[styles.cell, { color: score?.fairway === 'hit' ? '#2e7d32' : '#c62828' }]}>{fw}</Text>
      <Text style={[styles.cell, { color: '#2e7d32' }]}>{gir ? '●' : gir === false ? <Text style={{ color: '#bbb' }}>○</Text> : ''}</Text>
    </Pressable>
  );
}

function TotalRow({ label, strokes, par, played, strong }: { label: string; strokes: number; par: number; played: number; strong?: boolean }) {
  return (
    <View style={[styles.row, styles.totalRow]}>
      <Text style={[styles.cell, styles.totalText, strong && { fontWeight: '800' }]}>{label}</Text>
      <Text style={[styles.cell, styles.totalText]}>{par || '–'}</Text>
      <Text style={[styles.cell, styles.totalText, strong && { fontWeight: '800' }]}>{played ? strokes : ''}</Text>
      <Text style={[styles.cell, { flex: 4, textAlign: 'left', color: '#666' }]}>{played ? `${played} hole${played === 1 ? '' : 's'}` : ''}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Dist({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={[styles.distNum, { color }]}>{n}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  course: { fontSize: 18, fontWeight: '700' },
  date: { fontSize: 13, color: '#666', marginTop: 2 },
  bigRow: { flexDirection: 'row', marginTop: 14 },
  bigCell: { flex: 1, alignItems: 'center' },
  bigNum: { fontSize: 32, fontWeight: '800' },
  bigLabel: { fontSize: 10, color: '#888', letterSpacing: 1 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14 },
  stat: { width: '50%', paddingVertical: 6 },
  statValue: { fontSize: 16, fontWeight: '600' },
  statLabel: { fontSize: 12, color: '#888' },
  distRow: { flexDirection: 'row', marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ddd', paddingTop: 10 },
  distNum: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e0e0e0' },
  headRow: { backgroundColor: '#2e7d32' },
  headCell: { color: '#fff', fontWeight: '700', fontSize: 12 },
  cell: { flex: 1, textAlign: 'center', fontSize: 15 },
  cellBox: { flex: 1, alignItems: 'center' },
  scoreBadge: { minWidth: 28, textAlign: 'center', fontSize: 15, fontWeight: '700', borderRadius: 6, overflow: 'hidden', paddingVertical: 2 },
  totalRow: { backgroundColor: '#f1f8e9' },
  totalText: { fontWeight: '700' },
  hint: { textAlign: 'center', color: '#999', fontSize: 12, marginBottom: 8 },
  btn: { backgroundColor: '#fff', borderRadius: 10, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#ddd' },
  btnPrimary: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  btnText: { fontSize: 16, fontWeight: '600' },
  editor: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 10,
    borderTopLeftRadius: 16, borderTopRightRadius: 16,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: -2 },
  },
  editorHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editorTitle: { fontSize: 16, fontWeight: '700' },
  done: { fontSize: 16, color: '#1976d2', fontWeight: '600' },
});
