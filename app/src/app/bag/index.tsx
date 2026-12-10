import { Alert, FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { CLUB_TYPES, MAX_CLUBS, moveItem } from '../../bag/clubs';
import { reorderClubs, setClubActive, useClubs, type Club } from '../../db/clubs';

export default function BagScreen() {
  const clubs = useClubs();
  const activeCount = clubs.filter((c) => c.active).length;

  const move = (from: number, to: number) => reorderClubs(moveItem(clubs, from, to).map((c) => c.id));

  const sortByLoft = () =>
    Alert.alert('Sort by loft?', 'Orders clubs from least to most loft, putter last. Clubs with no loft keep their place at the end.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sort',
        onPress: () => {
          const key = (c: Club) => (c.type === 'putter' ? 1000 : c.loft ?? 999);
          reorderClubs(clubs.slice().sort((a, b) => key(a) - key(b) || a.sortOrder - b.sortOrder).map((c) => c.id));
        },
      },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'My bag',
          headerRight: () => (
            <Pressable onPress={() => router.push('/bag/edit')} hitSlop={10}>
              <Text style={styles.headerBtn}>Add</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        data={clubs}
        keyExtractor={(c) => String(c.id)}
        ListHeaderComponent={
          <Text style={[styles.count, activeCount > MAX_CLUBS && styles.countWarn]}>
            {activeCount} club{activeCount === 1 ? '' : 's'} in the bag
            {activeCount > MAX_CLUBS ? ` (the rules allow ${MAX_CLUBS})` : ''}
          </Text>
        }
        ListEmptyComponent={<Text style={styles.empty}>No clubs yet. Tap Add to build your bag.</Text>}
        ListFooterComponent={
          clubs.length > 1 ? (
            <View style={{ gap: 8, marginTop: 8 }}>
              <Pressable style={styles.btn} onPress={sortByLoft}>
                <Text style={styles.btnText}>Sort by loft</Text>
              </Pressable>
              <Text style={styles.hint}>
                Switch a club off to keep it out of the club picker without losing its history. Tap a club to edit it.
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item: club, index }) => (
          <View style={[styles.row, !club.active && { opacity: 0.45 }]}>
            <View style={styles.arrows}>
              <Pressable onPress={() => move(index, index - 1)} disabled={index === 0} hitSlop={6} style={styles.arrowBtn}>
                <Text style={[styles.arrow, index === 0 && styles.arrowOff]}>▲</Text>
              </Pressable>
              <Pressable onPress={() => move(index, index + 1)} disabled={index === clubs.length - 1} hitSlop={6} style={styles.arrowBtn}>
                <Text style={[styles.arrow, index === clubs.length - 1 && styles.arrowOff]}>▼</Text>
              </Pressable>
            </View>
            <Pressable
              style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.5 }]}
              onPress={() => router.push({ pathname: '/bag/edit', params: { id: String(club.id) } })}
            >
              <Text style={styles.name}>{club.name}</Text>
              <Text style={styles.sub}>
                {CLUB_TYPES.find((t) => t.type === club.type)?.label ?? club.type}
                {club.loft !== null ? ` · ${club.loft}°` : ''}
              </Text>
            </Pressable>
            <Switch value={club.active} onValueChange={(v) => setClubActive(club.id, v)} />
          </View>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 8 },
  headerBtn: { fontSize: 16, color: '#2e7d32', fontWeight: '600' },
  count: { fontSize: 14, color: '#555', marginBottom: 4 },
  countWarn: { color: '#c62828', fontWeight: '700' },
  empty: { textAlign: 'center', color: '#888', marginTop: 40 },
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, paddingRight: 14,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 },
  },
  arrows: { paddingHorizontal: 8 },
  arrowBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  arrow: { fontSize: 14, color: '#2e7d32' },
  arrowOff: { color: '#ddd' },
  name: { fontSize: 17, fontWeight: '600' },
  sub: { fontSize: 13, color: '#777', marginTop: 2 },
  btn: { backgroundColor: '#fff', borderRadius: 10, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#ddd' },
  btnText: { fontSize: 15, fontWeight: '600' },
  hint: { textAlign: 'center', color: '#999', fontSize: 12, paddingHorizontal: 12 },
});
