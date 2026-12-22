import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors } from '@/constants/theme';
import { HistoryProvider } from '@/features/history/HistoryContext';
import { SettingsProvider } from '@/features/settings/SettingsContext';
import { UploadProvider } from '@/features/upload/UploadContext';
import { VaultProvider } from '@/features/vault/VaultContext';

export default function RootLayout() {
  return (
    <SettingsProvider>
      <VaultProvider>
        <UploadProvider>
          <HistoryProvider>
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
          </HistoryProvider>
        </UploadProvider>
      </VaultProvider>
    </SettingsProvider>
  );
}
