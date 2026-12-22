import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { AnalysisProvider } from '@/features/analysis/AnalysisContext';
import { DocumentsProvider } from '@/features/documents/DocumentsContext';
import { HistoryProvider } from '@/features/history/HistoryContext';
import { AppLockGate } from '@/features/lock/AppLockScreen';
import { AppLockProvider } from '@/features/lock/AppLockContext';
import { SettingsProvider } from '@/features/settings/SettingsContext';
import { UploadProvider } from '@/features/upload/UploadContext';
import { VaultProvider } from '@/features/vault/VaultContext';

export default function RootLayout() {
  return (
    <SettingsProvider>
      <VaultProvider>
        <UploadProvider>
          <AnalysisProvider>
            <HistoryProvider>
              <DocumentsProvider>
                <AppLockProvider>
                  <StatusBar style="dark" />
                  <View style={styles.root}>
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
                    </Stack>
                    <AppLockGate />
                  </View>
                </AppLockProvider>
              </DocumentsProvider>
            </HistoryProvider>
          </AnalysisProvider>
        </UploadProvider>
      </VaultProvider>
    </SettingsProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
