import React from 'react';
import { View, StyleSheet } from 'react-native';

interface OutlineBellIconProps {
  size?: number;
  color?: string;
  hasUnread?: boolean;
}

export const OutlineBellIcon: React.FC<OutlineBellIconProps> = ({
  size = 20,
  color = '#291809',
  hasUnread = false,
}) => {
  const scale = size / 20;

  return (
    <View style={[styles.container, { width: size, height: size * 1.1 }]}>
      {/* Top hanger loop */}
      <View
        style={[
          styles.loop,
          {
            width: 5 * scale,
            height: 5 * scale,
            borderRadius: 2.5 * scale,
            borderWidth: 1.6 * scale,
            borderColor: color,
          },
        ]}
      />

      {/* Bell main body dome */}
      <View
        style={[
          styles.bellBody,
          {
            width: 15 * scale,
            height: 12 * scale,
            borderTopLeftRadius: 7.5 * scale,
            borderTopRightRadius: 7.5 * scale,
            borderBottomLeftRadius: 2 * scale,
            borderBottomRightRadius: 2 * scale,
            borderWidth: 1.6 * scale,
            borderBottomWidth: 0,
            borderColor: color,
          },
        ]}
      />

      {/* Flared bottom rim */}
      <View
        style={[
          styles.rim,
          {
            width: 19 * scale,
            height: 1.8 * scale,
            borderRadius: 1 * scale,
            backgroundColor: color,
          },
        ]}
      />

      {/* Clapper at bottom */}
      <View
        style={[
          styles.clapper,
          {
            width: 5 * scale,
            height: 3 * scale,
            borderBottomLeftRadius: 2.5 * scale,
            borderBottomRightRadius: 2.5 * scale,
            backgroundColor: color,
          },
        ]}
      />

      {/* Unread indicator dot */}
      {hasUnread && (
        <View
          style={[
            styles.unreadDot,
            {
              width: 6 * scale,
              height: 6 * scale,
              borderRadius: 3 * scale,
              top: 0,
              right: 0,
            },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  loop: {
    marginBottom: -1,
  },
  bellBody: {},
  rim: {
    marginTop: -0.5,
  },
  clapper: {
    marginTop: 0.5,
  },
  unreadDot: {
    position: 'absolute',
    backgroundColor: '#ef4444',
    borderWidth: 1,
    borderColor: '#ffffff',
  },
});
