import React, { useRef, useEffect } from 'react';
import {
  View,
  Animated,
  Dimensions,
  StyleSheet,
  Platform,
} from 'react-native';

const PanResponder = ((require('react-native') as any).PanResponder || (Animated as any).PanResponder);

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface SwipeBackContainerProps {
  children: React.ReactNode;
  onBack: () => void;
  enabled?: boolean;
}

/**
 * SwipeBackContainer
 *
 * Implements native-style left-edge swipe-to-go-back gesture for iOS & Android.
 * - Only triggers when swipe begins at the left screen edge (x0 <= 35px).
 * - Avoids conflicting with horizontal carousels, sliders, and buttons.
 * - Slides the screen smoothly off to the right and calls `onBack()`.
 */
export const SwipeBackContainer: React.FC<SwipeBackContainerProps> = ({
  children,
  onBack,
  enabled = true,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const isSwiping = useRef(false);

  // Reset translateX whenever enabled or screen changes
  useEffect(() => {
    translateX.setValue(0);
    isSwiping.current = false;
  }, [enabled]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        if (!enabled) return false;
        // Must start strictly near left edge and drag horizontally to the right
        const startsAtEdge = evt.nativeEvent.pageX <= 28 || gestureState.x0 <= 28;
        const isDraggingRight = gestureState.dx > 16;
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 2;
        return startsAtEdge && isDraggingRight && isHorizontal;
      },
      onMoveShouldSetPanResponderCapture: (evt, gestureState) => {
        if (!enabled) return false;
        const startsAtEdge = evt.nativeEvent.pageX <= 28 || gestureState.x0 <= 28;
        const isDraggingRight = gestureState.dx > 16;
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 2;
        return startsAtEdge && isDraggingRight && isHorizontal;
      },
      onPanResponderGrant: () => {
        isSwiping.current = true;
      },
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dx > 0) {
          translateX.setValue(gestureState.dx);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (!isSwiping.current) return;
        isSwiping.current = false;

        const threshold = SCREEN_WIDTH * 0.28;
        const velocityThreshold = 0.35;

        if (gestureState.dx > threshold || gestureState.vx > velocityThreshold) {
          // Complete swipe-to-go-back
          Animated.timing(translateX, {
            toValue: SCREEN_WIDTH,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            translateX.setValue(0);
            onBack();
          });
        } else {
          // Snap back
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
    inputRange: [0, SCREEN_WIDTH],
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
