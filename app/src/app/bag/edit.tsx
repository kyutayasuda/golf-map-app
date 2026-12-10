import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { availablePresets, CLUB_TYPES, parseLoft, type ClubSpec, type ClubType } from '../../bag/clubs';
import { addClub, deleteClub, getClub, updateClub, useClubs } from '../../db/clubs';
import { shotCountForClub } from '../../db/shots';

/** Add a club (no id param) or edit one (?id=). */
export default function EditClubScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing] = useState(() => (id ? getClub(Number(id)) : null));
  const clubs = useClubs();

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<ClubType>(existing?.type ?? 'iron');
  const [loft, setLoft] = useState(existing?.loft != null ? String(existing.loft) : '');

  const presets = existing ? [] : availablePresets(clubs.map((c) => c.name));

  const applyPreset = (p: ClubSpec) => {
    setName(p.name);
    setType(p.type);
    setLoft(p.loft !== null ? String(p.loft) : '');
  };

  const save = () => {
    const n = name.trim();
    if (!n) return Alert.alert('Name needed', 'Give the club a name, e.g. "7 Iron".');
    const dup = clubs.some((c) => c.id !== existing?.id && c.name.trim().toLowerCase() === n.toLowerCase());
    if (dup) return Alert.alert('Already in your bag', `You already have a club called "${n}".`);
    const l = parseLoft(loft);
    if (!l.ok) return Alert.alert('Check the loft', 'Loft should be a number of degrees between 0 and 90, or blank.');
    const spec: ClubSpec = { name: n, type, loft: l.value };
    if (existing) updateClub(existing.id, spec);
    else addClub(spec);
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    const n = shotCountForClub(existing.id);
    if (n > 0) {
      return Alert.alert(
        `${existing.name} has ${n} shot${n === 1 ? '' : 's'}`,
        'Deleting it would lose those shots from your club stats. Switch it off in the bag instead to hide it from the club picker.',
      );
    }
    Alert.alert(`Delete ${existing.name}?`, 'To keep it but hide it from the club picker, switch it off instead.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { deleteClub(existing.id); router.back(); } },
    ]);
  };

  if (id && !existing) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Club' }} />
        <Text>Club not found.</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: existing ? 'Edit club' : 'Add club',
          headerRight: () => (
            <Pressable onPress={save} hitSlop={10}>
              <Text style={styles.headerBtn}>Save</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        {presets.length > 0 && (
          <>
            <Text style={styles.label}>QUICK ADD</Text>
            <View style={styles.chips}>
              {presets.map((p) => (
                <Pressable key={p.name} style={[styles.chip, name === p.name && styles.chipOn]} onPress={() => applyPreset(p)}>
                  <Text style={[styles.chipText, name === p.name && styles.chipTextOn]}>{p.name}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Text style={styles.label}>NAME</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. 7 Iron" autoCapitalize="words" returnKeyType="done" />

        <Text style={styles.label}>TYPE</Text>
        <View style={styles.chips}>
          {CLUB_TYPES.map((t) => (
            <Pressable key={t.type} style={[styles.chip, type === t.type && styles.chipOn]} onPress={() => setType(t.type)}>
              <Text style={[styles.chipText, type === t.type && styles.chipTextOn]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>LOFT (DEGREES, OPTIONAL)</Text>
        <TextInput style={styles.input} value={loft} onChangeText={setLoft} placeholder="e.g. 33" keyboardType="decimal-pad" />
        <Text style={styles.hint}>Loft sets where a new club goes in the bag, and the order for "Sort by loft".</Text>

        <Pressable style={[styles.btn, styles.btnPrimary]} onPress={save}>
          <Text style={[styles.btnText, { color: '#fff' }]}>{existing ? 'Save' : 'Add to bag'}</Text>
        </Pressable>
        {existing && (
          <Pressable style={styles.btn} onPress={remove}>
            <Text style={[styles.btnText, { color: '#c62828' }]}>Delete club</Text>
          </Pressable>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  wrap: { padding: 16, paddingBottom: 40 },
  headerBtn: { fontSize: 16, color: '#2e7d32', fontWeight: '600' },
  label: { fontSize: 11, color: '#888', letterSpacing: 1, marginTop: 18, marginBottom: 8 },
  input: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#ddd', paddingHorizontal: 12, paddingVertical: 12, fontSize: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 16, borderWidth: 1, borderColor: '#ccc', backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: '#2e7d32', borderColor: '#2e7d32' },
  chipText: { fontSize: 14, fontWeight: '500' },
  chipTextOn: { color: '#fff' },
  hint: { fontSize: 12, color: '#999', marginTop: 6 },
  btn: { backgroundColor: '#fff', borderRadius: 10, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#ddd', marginTop: 12 },
  btnPrimary: { backgroundColor: '#2e7d32', borderColor: '#2e7d32', marginTop: 28 },
  btnText: { fontSize: 16, fontWeight: '600' },
});
