import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors } from '@/constants/theme';
import { VaultProvider } from '@/features/vault/VaultContext';

export default function RootLayout() {
  return (
    <VaultProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.background },
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="edit-vault" />
        <Stack.Screen name="upload" />
        <Stack.Screen name="analysis" />
        <Stack.Screen name="guide" />
        <Stack.Screen name="history" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="lock" />
      </Stack>
    </VaultProvider>
  );
}
