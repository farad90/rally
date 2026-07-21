/**
 * Root layout: fonts (Latin + Arabic-script stacks + mono), i18n bootstrap,
 * safe area, status bar. Splash holds until fonts are ready.
 */
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Archivo_700Bold, Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { Inter_400Regular, Inter_500Medium, Inter_700Bold } from '@expo-google-fonts/inter';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import {
  Vazirmatn_400Regular, Vazirmatn_500Medium,
  Vazirmatn_700Bold, Vazirmatn_800ExtraBold,
} from '@expo-google-fonts/vazirmatn';
import '@/i18n'; // side-effect: initializes i18next before first render

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded] = useFonts({
    Archivo_700Bold, Archivo_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_700Bold,
    IBMPlexMono_600SemiBold,
    Vazirmatn_400Regular, Vazirmatn_500Medium, Vazirmatn_700Bold, Vazirmatn_800ExtraBold,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" backgroundColor="#F3F4F1" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="account" options={{ presentation: 'modal' }} />
        <Stack.Screen name="messages" options={{ presentation: 'modal' }} />
        <Stack.Screen name="chat/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="coach/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="create" options={{ presentation: 'modal' }} />
        <Stack.Screen name="partner-request" options={{ presentation: 'modal' }} />
        <Stack.Screen name="challenge/pick-opponent" options={{ presentation: 'modal' }} />
        <Stack.Screen name="challenge/confirm" options={{ presentation: 'modal' }} />
        <Stack.Screen name="challenge/schedule" options={{ presentation: 'modal' }} />
        <Stack.Screen name="match/report-score" options={{ presentation: 'modal' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
