import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

const TAB_CONFIG: Record<
  string,
  { label: string; icon: keyof typeof Feather.glyphMap }
> = {
  index: { label: 'Ana Sayfa', icon: 'home' },
  places: { label: 'Mekanlar', icon: 'map-pin' },
  movies: { label: 'Filmler', icon: 'film' },
  days: { label: 'Günler', icon: 'calendar' },
};

function WebTabIcon({ name, color }: { name: string; color: string }) {
  const props = {
    width: 19,
    height: 19,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  if (name === 'index') {
    return React.createElement(
      'svg',
      props,
      React.createElement('path', { d: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }),
      React.createElement('polyline', { points: '9 22 9 12 15 12 15 22' })
    );
  }
  if (name === 'places') {
    return React.createElement(
      'svg',
      props,
      React.createElement('path', { d: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z' }),
      React.createElement('circle', { cx: '12', cy: '10', r: '3' })
    );
  }
  if (name === 'movies') {
    return React.createElement(
      'svg',
      props,
      React.createElement('rect', { x: '2', y: '2', width: '20', height: '20', rx: '2.18', ry: '2.18' }),
      React.createElement('line', { x1: '7', y1: '2', x2: '7', y2: '22' }),
      React.createElement('line', { x1: '17', y1: '2', x2: '17', y2: '22' }),
      React.createElement('line', { x1: '2', y1: '12', x2: '22', y2: '12' }),
      React.createElement('line', { x1: '2', y1: '7', x2: '7', y2: '7' }),
      React.createElement('line', { x1: '2', y1: '17', x2: '7', y2: '17' }),
      React.createElement('line', { x1: '17', y1: '17', x2: '22', y2: '17' }),
      React.createElement('line', { x1: '17', y1: '7', x2: '22', y2: '7' })
    );
  }
  return React.createElement(
    'svg',
    props,
    React.createElement('rect', { x: '3', y: '4', width: '18', height: '18', rx: '2', ry: '2' }),
    React.createElement('line', { x1: '16', y1: '2', x2: '16', y2: '6' }),
    React.createElement('line', { x1: '8', y1: '2', x2: '8', y2: '6' }),
    React.createElement('line', { x1: '3', y1: '10', x2: '21', y2: '10' })
  );
}

function FloatingTabBar({ state, navigateToTab, navigation }: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottomOffset =
    Platform.OS === 'web' ? 22 : Math.max(insets.bottom, 12) + 6;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: bottomOffset }]}
    >
      <View style={styles.pill}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const cfg = TAB_CONFIG[route.name] || {
            label: route.name,
            icon: 'circle' as const,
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
                {Platform.OS === 'web' ? (
                  <WebTabIcon name={route.name} color={iconColor} />
                ) : (
                  <Feather name={cfg.icon} size={18} color={iconColor} />
                )}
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
