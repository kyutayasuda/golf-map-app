import { Pressable, Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack>
        <Stack.Screen
          name="index"
          options={{
            title: 'Courses',
            headerRight: () => (
              <Pressable onPress={() => router.push('/history')} hitSlop={10}>
                <Text style={{ fontSize: 16, color: '#2e7d32', fontWeight: '600' }}>Rounds</Text>
              </Pressable>
            ),
          }}
        />
        <Stack.Screen name="course/[slug]" options={{ headerShown: false }} />
        <Stack.Screen name="round/[id]" options={{ title: 'Scorecard' }} />
        <Stack.Screen name="history" options={{ title: 'Rounds' }} />
      </Stack>
    </>
  );
}
