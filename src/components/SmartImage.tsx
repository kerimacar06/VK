import { Image as ExpoImage, ImageContentFit } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { colors } from '../theme/tokens';
import { AppIcon } from './Icon';

interface SmartImageProps {
  source: string | number;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  objectPosition?: string;
  priority?: 'low' | 'normal' | 'high';
  showLoader?: boolean;
  backgroundColor?: string;
}

function appendRetryParam(uri: string, attempt: number): string {
  if (attempt <= 0) return uri;
  if (uri.startsWith('data:') || uri.startsWith('blob:') || uri.startsWith('file:')) {
    return uri;
  }
  const sep = uri.includes('?') ? '&' : '?';
  return `${uri}${sep}_r=${attempt}`;
}

function SmartImageInner({
  source,
  style,
  contentFit = 'cover',
  objectPosition = 'center center',
  priority = 'normal',
  showLoader = true,
  backgroundColor = colors.surfaceMuted,
}: SmartImageProps) {
  const isRemoteString = typeof source === 'string';
  const [loaded, setLoaded] = useState(!isRemoteString);
  const [retryCount, setRetryCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  const handleWebImgRef = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
      setFailed(false);
    }
  }, []);

  const handleError = () => {
    if (retryCount < 2) {
      const nextAttempt = retryCount + 1;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => {
        setRetryCount(nextAttempt);
      }, nextAttempt * 1100);
    } else {
      setFailed(true);
      setLoaded(true);
    }
  };

  const handleManualRetry = () => {
    setFailed(false);
    setLoaded(false);
    setRetryCount((c) => c + 1);
  };

  if (Platform.OS === 'web' && isRemoteString) {
    const uri = appendRetryParam(source, retryCount);
    return (
      <View style={[styles.container, { backgroundColor }, style]}>
        {!failed ? (
          React.createElement('img', {
            ref: handleWebImgRef,
            src: uri,
            alt: '',
            loading: 'eager',
            decoding: 'async',
            fetchPriority: priority === 'high' ? 'high' : 'auto',
            draggable: false,
            onLoad: () => {
              setLoaded(true);
              setFailed(false);
            },
            onError: handleError,
            style: {
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: contentFit,
              objectPosition,
              opacity: loaded ? 1 : 0,
              transition: 'opacity 180ms ease-out',
              display: 'block',
              pointerEvents: 'none',
            },
          })
        ) : (
          <Pressable onPress={handleManualRetry} style={styles.retryOverlay}>
            <AppIcon name="refresh-cw" size={18} color={colors.textSecondary} />
          </Pressable>
        )}
        {showLoader && !loaded && !failed ? (
          <View pointerEvents="none" style={styles.loaderOverlay}>
            <ActivityIndicator size="small" color={colors.textMuted} />
          </View>
        ) : null}
      </View>
    );
  }

  const nativeSource = isRemoteString
    ? { uri: appendRetryParam(source, retryCount) }
    : source;

  return (
    <View style={[styles.container, { backgroundColor }, style]}>
      {!failed ? (
        <ExpoImage
          source={nativeSource}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          contentPosition={objectPosition as any}
          cachePolicy="memory-disk"
          priority={priority}
          transition={180}
          onLoad={() => {
            setLoaded(true);
            setFailed(false);
          }}
          onError={handleError}
        />
      ) : (
        <Pressable onPress={handleManualRetry} style={styles.retryOverlay}>
          <AppIcon name="refresh-cw" size={18} color={colors.textSecondary} />
        </Pressable>
      )}
      {showLoader && isRemoteString && !loaded && !failed ? (
        <View pointerEvents="none" style={styles.loaderOverlay}>
          <ActivityIndicator size="small" color={colors.textMuted} />
        </View>
      ) : null}
    </View>
  );
}

export function SmartImage(props: SmartImageProps) {
  return <SmartImageInner key={String(props.source)} {...props} />;
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
