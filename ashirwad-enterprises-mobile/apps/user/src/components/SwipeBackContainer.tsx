import React, { useRef, useEffect } from 'react';
import {
  View,
  Animated,
  Dimensions,
  StyleSheet,
  Platform,
} from 'react-native';

const useWindowDimensions: () => { width: number; height: number } =
  (require('react-native') as any).useWindowDimensions || (() => Dimensions.get('window'));

const PanResponder = ((require('react-native') as any).PanResponder || (Animated as any).PanResponder);

interface SwipeBackContainerProps {
  children: React.ReactNode;
  onBack: () => void;
  enabled?: boolean;
  screenKey?: string;
}

/**
 * SwipeBackContainer
 *
 * Implements native-style left-edge swipe-to-go-back gesture for iOS & Android.
 * - Uses fresh refs for `enabled` and `onBack` so stale closures never block gestures.
 * - Resets translateX cleanly on `screenKey` transitions.
 * - Only triggers when swipe begins at the left screen edge (x0 <= 34px).
 */
export const SwipeBackContainer: React.FC<SwipeBackContainerProps> = ({
  children,
  onBack,
  enabled = true,
  screenKey,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const widthRef = useRef(windowWidth);
  widthRef.current = windowWidth;

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const translateX = useRef(new Animated.Value(0)).current;
  const isSwiping = useRef(false);

  // Reset translateX whenever enabled or screenKey changes
  useEffect(() => {
    translateX.setValue(0);
    isSwiping.current = false;
  }, [enabled, screenKey, translateX]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (evt: any, gestureState: any) => {
        if (!enabledRef.current) return false;
        const startsAtEdge = evt.nativeEvent.pageX <= 34 || gestureState.x0 <= 34;
        const isDraggingRight = gestureState.dx > 12;
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.7;
        return startsAtEdge && isDraggingRight && isHorizontal;
      },
      onMoveShouldSetPanResponderCapture: (evt: any, gestureState: any) => {
        if (!enabledRef.current) return false;
        const startsAtEdge = evt.nativeEvent.pageX <= 34 || gestureState.x0 <= 34;
        const isDraggingRight = gestureState.dx > 14;
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.8;
        return startsAtEdge && isDraggingRight && isHorizontal;
      },
      onPanResponderGrant: () => {
        isSwiping.current = true;
      },
      onPanResponderMove: (_: any, gestureState: any) => {
        if (gestureState.dx > 0) {
          translateX.setValue(gestureState.dx);
        }
      },
      onPanResponderRelease: (_: any, gestureState: any) => {
        if (!isSwiping.current) return;
        isSwiping.current = false;

        const currentW = widthRef.current || 360;
        const threshold = currentW * 0.26;
        const velocityThreshold = 0.32;

        if (gestureState.dx > threshold || gestureState.vx > velocityThreshold) {
          Animated.timing(translateX, {
            toValue: currentW,
            duration: 165,
            useNativeDriver: true,
          }).start(() => {
            translateX.setValue(0);
            onBackRef.current?.();
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            friction: 8,
            tension: 50,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        isSwiping.current = false;
        Animated.spring(translateX, {
          toValue: 0,
          friction: 8,
          tension: 50,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  if (!enabled) {
    return <View style={styles.container}>{children}</View>;
  }

  // Shadow opacity fades as the screen moves off-screen
  const shadowOpacity = translateX.interpolate({
    inputRange: [0, windowWidth || 360],
    outputRange: [0.18, 0],
    extrapolate: 'clamp',
  });

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateX }],
          shadowOpacity,
        },
      ]}
      {...panResponder.panHandlers}
    >
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    shadowColor: '#000000',
    shadowOffset: { width: -3, height: 0 },
    shadowRadius: 8,
    elevation: 8,
  },
});
