import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack>
        <Stack.Screen name="index" options={{ title: 'Courses' }} />
        <Stack.Screen name="course/[slug]" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
