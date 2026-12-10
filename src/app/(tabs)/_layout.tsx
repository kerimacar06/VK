import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, AppIconName } from '../../components/Icon';
import { radius } from '../../theme/tokens';

interface FloatingTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string }[];
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: any) => { defaultPrevented?: boolean };
    navigate: (name: string) => void;
  };
}

const TAB_CONFIG: Record<string, { label: string; icon: AppIconName }> = {
  index: { label: 'Ana Sayfa', icon: 'home' },
  places: { label: 'Mekanlar', icon: 'map-pin' },
  movies: { label: 'Filmler', icon: 'film' },
  days: { label: 'Günler', icon: 'calendar' },
};

function FloatingTabBar({ state, navigateToTab, navigation }: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const wrapperBottomStyle =
    Platform.OS === 'web'
      ? ({ bottom: 'max(14px, calc(env(safe-area-inset-bottom, 0px) + 2px))' } as any)
      : { bottom: Math.max(insets.bottom, 12) + 8 };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, wrapperBottomStyle]}
    >
      <View style={styles.pill}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const cfg = TAB_CONFIG[route.name] || {
            label: route.name,
            icon: 'circle' as AppIconName,
          };
          const iconColor = isFocused ? '#FFFFFF' : 'rgba(255, 255, 255, 0.52)';

          const onPress = () => {
            if (isFocused) return;
            if (navigateToTab) {
              navigateToTab(route.key);
              return;
            }
            if (navigation) {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              style={[styles.tabItem, isFocused && styles.tabItemActive]}
            >
              <View style={styles.iconBox}>
                <AppIcon name={cfg.icon} size={19} color={iconColor} />
              </View>
              <Text
                style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
                numberOfLines={1}
              >
                {cfg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Ana Sayfa' }} />
      <Tabs.Screen name="places" options={{ title: 'Mekanlar' }} />
      <Tabs.Screen name="movies" options={{ title: 'Filmler' }} />
      <Tabs.Screen name="days" options={{ title: 'Günler' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(28, 25, 23, 0.94)',
    borderRadius: radius.full,
    padding: 6,
    width: '100%',
    maxWidth: 420,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: radius.full,
    gap: 3,
  },
  iconBox: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabItemActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.52)',
  },
  tabLabelActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
