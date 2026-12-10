import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { getCourse } from '../course/courses';
import { isInProgress, useRounds } from '../db/rounds';
import { fmtDate } from '../scoring/format';
import { fmtToPar, summarise } from '../scoring/score';

export default function HistoryScreen() {
  const { rounds, scores } = useRounds();

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.list}
      data={rounds}
      keyExtractor={(r) => String(r.id)}
      ListEmptyComponent={<Text style={styles.empty}>No rounds yet. Open a course and enter a score to start one.</Text>}
      renderItem={({ item: round }) => {
        const course = getCourse(round.courseSlug);
        const sum = course ? summarise(course.holes, scores.get(round.id) ?? []) : null;
        const tag = round.finishedAt !== null ? null : isInProgress(round) ? 'In progress' : 'Unfinished';
        return (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.6 }]}
            onPress={() => router.push({ pathname: '/round/[id]', params: { id: String(round.id) } })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{course?.name ?? round.courseSlug}</Text>
              <Text style={styles.sub}>{fmtDate(round.startedAt)}</Text>
              <Text style={styles.meta}>
                {sum ? `${sum.holesPlayed}/${course!.holes.length} holes` : ''}
                {sum && sum.girPossible ? ` · GIR ${sum.gir}/${sum.girPossible}` : ''}
                {sum && sum.holesWithPutts ? ` · ${sum.putts} putts` : ''}
              </Text>
              {tag && <Text style={[styles.tag, tag === 'In progress' && styles.tagLive]}>{tag}</Text>}
            </View>
            {sum && sum.holesPlayed > 0 && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.strokes}>{sum.strokes}</Text>
                <Text style={styles.toPar}>{fmtToPar(sum.toPar)}</Text>
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  empty: { textAlign: 'center', color: '#888', marginTop: 40, paddingHorizontal: 24 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 16,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  name: { fontSize: 17, fontWeight: '600' },
  sub: { fontSize: 13, color: '#666', marginTop: 2 },
  meta: { fontSize: 13, color: '#2e7d32', marginTop: 6 },
  tag: { alignSelf: 'flex-start', marginTop: 6, fontSize: 11, fontWeight: '700', color: '#666', backgroundColor: '#eee', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  tagLive: { color: '#fff', backgroundColor: '#2e7d32' },
  strokes: { fontSize: 28, fontWeight: '800' },
  toPar: { fontSize: 15, color: '#444', fontWeight: '600' },
});
