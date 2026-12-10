import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { COURSES, coursePar, courseLengthM } from '../course/courses';
import { distanceM, fmt } from '../geo/geo';
import { useGolferLocation } from '../location/useGolferLocation';
import { useUnit } from '../settings';

export default function CourseList() {
  const gps = useGolferLocation();
  const [unit] = useUnit();

  // Nearest course first once we know where the golfer is.
  const courses = useMemo(() => {
    const withDist = COURSES.map((c) => ({
      course: c,
      km: gps.position ? distanceM(gps.position, c.holes[0].tee) / 1000 : null,
    }));
    if (gps.position) withDist.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
    return withDist;
  }, [gps.position]);

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={courses}
      keyExtractor={(x) => x.course.slug}
      ListFooterComponent={<Text style={styles.footer}>Course data © OpenStreetMap contributors (ODbL)</Text>}
      renderItem={({ item: { course, km } }) => (
        <Pressable
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.6 }]}
          onPress={() => router.push({ pathname: '/course/[slug]', params: { slug: course.slug } })}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{course.name}</Text>
            <Text style={styles.sub}>{course.suburb}</Text>
            <Text style={styles.meta}>
              {course.holes.length} holes · Par {coursePar(course)} · {fmt(courseLengthM(course), unit)} {unit}
            </Text>
          </View>
          {km !== null && <Text style={styles.km}>{km < 10 ? km.toFixed(1) : Math.round(km)} km</Text>}
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  name: { fontSize: 17, fontWeight: '600' },
  sub: { fontSize: 14, color: '#666', marginTop: 2 },
  meta: { fontSize: 13, color: '#2e7d32', marginTop: 6 },
  km: { fontSize: 15, color: '#444', marginLeft: 12 },
  footer: { textAlign: 'center', color: '#999', fontSize: 12, marginTop: 8 },
});
