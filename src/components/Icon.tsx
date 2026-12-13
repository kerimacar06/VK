import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Platform } from 'react-native';

export type AppIconName =
  | 'home'
  | 'map-pin'
  | 'film'
  | 'calendar'
  | 'plus'
  | 'search'
  | 'x'
  | 'chevron-right'
  | 'chevron-left'
  | 'external-link'
  | 'star'
  | 'check'
  | 'image'
  | 'camera'
  | 'trash-2'
  | 'refresh-cw'
  | 'bell'
  | 'circle';

interface IconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

function renderWebSvg(
  name: AppIconName,
  size: number,
  color: string,
  strokeWidth: number
) {
  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    style: { flexShrink: 0, display: 'block' },
  };

  switch (name) {
    case 'home':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('path', {
          d: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
        }),
        React.createElement('polyline', { points: '9 22 9 12 15 12 15 22' })
      );
    case 'map-pin':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('path', {
          d: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z',
        }),
        React.createElement('circle', { cx: '12', cy: '10', r: '3' })
      );
    case 'film':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('rect', {
          x: '2',
          y: '2',
          width: '20',
          height: '20',
          rx: '2.18',
          ry: '2.18',
        }),
        React.createElement('line', { x1: '7', y1: '2', x2: '7', y2: '22' }),
        React.createElement('line', { x1: '17', y1: '2', x2: '17', y2: '22' }),
        React.createElement('line', { x1: '2', y1: '12', x2: '22', y2: '12' }),
        React.createElement('line', { x1: '2', y1: '7', x2: '7', y2: '7' }),
        React.createElement('line', { x1: '2', y1: '17', x2: '7', y2: '17' }),
        React.createElement('line', { x1: '17', y1: '17', x2: '22', y2: '17' }),
        React.createElement('line', { x1: '17', y1: '7', x2: '22', y2: '7' })
      );
    case 'calendar':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('rect', {
          x: '3',
          y: '4',
          width: '18',
          height: '18',
          rx: '2',
          ry: '2',
        }),
        React.createElement('line', { x1: '16', y1: '2', x2: '16', y2: '6' }),
        React.createElement('line', { x1: '8', y1: '2', x2: '8', y2: '6' }),
        React.createElement('line', { x1: '3', y1: '10', x2: '21', y2: '10' })
      );
    case 'plus':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('line', { x1: '12', y1: '5', x2: '12', y2: '19' }),
        React.createElement('line', { x1: '5', y1: '12', x2: '19', y2: '12' })
      );
    case 'search':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('circle', { cx: '11', cy: '11', r: '8' }),
        React.createElement('line', { x1: '21', y1: '21', x2: '16.65', y2: '16.65' })
      );
    case 'x':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('line', { x1: '18', y1: '6', x2: '6', y2: '18' }),
        React.createElement('line', { x1: '6', y1: '6', x2: '18', y2: '18' })
      );
    case 'chevron-right':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('polyline', { points: '9 18 15 12 9 6' })
      );
    case 'chevron-left':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('polyline', { points: '15 18 9 12 15 6' })
      );
    case 'external-link':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('path', {
          d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
        }),
        React.createElement('polyline', { points: '15 3 21 3 21 9' }),
        React.createElement('line', { x1: '10', y1: '14', x2: '21', y2: '3' })
      );
    case 'star':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('polygon', {
          points:
            '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2',
        })
      );
    case 'check':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('polyline', { points: '20 6 9 17 4 12' })
      );
    case 'image':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('rect', {
          x: '3',
          y: '3',
          width: '18',
          height: '18',
          rx: '2',
          ry: '2',
        }),
        React.createElement('circle', { cx: '8.5', cy: '8.5', r: '1.5' }),
        React.createElement('polyline', { points: '21 15 16 10 5 21' })
      );
    case 'camera':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('path', {
          d: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z',
        }),
        React.createElement('circle', { cx: '12', cy: '13', r: '4' })
      );
    case 'trash-2':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('polyline', { points: '3 6 5 6 21 6' }),
        React.createElement('path', {
          d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
        }),
        React.createElement('line', { x1: '10', y1: '11', x2: '10', y2: '17' }),
        React.createElement('line', { x1: '14', y1: '11', x2: '14', y2: '17' })
      );
    case 'refresh-cw':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('polyline', { points: '23 4 23 10 17 10' }),
        React.createElement('polyline', { points: '1 20 1 14 7 14' }),
        React.createElement('path', {
          d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
        })
      );
    case 'bell':
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('path', { d: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9' }),
        React.createElement('path', { d: 'M13.73 21a2 2 0 0 1-3.46 0' })
      );
    default:
      return React.createElement(
        'svg',
        svgProps,
        React.createElement('circle', { cx: '12', cy: '12', r: '9' })
      );
  }
}

export function AppIcon({
  name,
  size = 18,
  color = '#23201D',
  strokeWidth = 2,
}: IconProps) {
  if (Platform.OS === 'web') {
    return renderWebSvg(name, size, color, strokeWidth);
  }
  return <Feather name={name} size={size} color={color} />;
}
