import { NavigationBar } from 'expo-navigation-bar';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NotificationBridge } from '../components/NotificationBridge';
import { AppProvider, useApp } from '../context/AppContext';
import { colors } from '../theme/tokens';

function RootNavigator() {
  const { ready } = useApp();

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="place/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="movie/[id]" options={{ headerShown: false }} />
      </Stack>
      <NotificationBridge />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const applyImmersive = () => {
      try {
        StatusBar.setHidden(true, 'none');
        NavigationBar.setHidden(true);
      } catch {
        // Ignore on unsupported environments
      }
    };

    applyImmersive();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        applyImmersive();
      }
    });

    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar hidden style="dark" />
          {Platform.OS === 'android' ? <NavigationBar hidden /> : null}
          <RootNavigator />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
