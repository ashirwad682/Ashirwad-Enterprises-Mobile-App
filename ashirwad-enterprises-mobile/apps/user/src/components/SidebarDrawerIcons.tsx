import React from 'react';
import { View, StyleSheet, Text } from 'react-native';

interface DrawerIconProps {
  color?: string;
  size?: number;
}

// ─── 1. Crown Icon (VIP Dashboard) ───
export const DrawerCrownIcon: React.FC<DrawerIconProps> = ({ color = '#78350f', size = 20 }) => (
  <Text style={{ fontSize: size, color }}>👑</Text>
);

// ─── 2. Delivery Truck Icon (Track Order & Shipping Policy) ───
export const DrawerTruckIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 22 * s, height: 16 * s }]}>
      {/* Truck Body Frame */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', width: 20 * s, height: 12 * s }}>
        {/* Cargo Box */}
        <View
          style={{
            width: 12 * s,
            height: 12 * s,
            borderWidth: 1.6 * s,
            borderColor: color,
            borderRadius: 2 * s,
            borderRightWidth: 1 * s,
          }}
        />
        {/* Cab */}
        <View
          style={{
            width: 7 * s,
            height: 9 * s,
            borderWidth: 1.6 * s,
            borderLeftWidth: 0,
            borderColor: color,
            borderTopRightRadius: 4 * s,
            borderBottomRightRadius: 2 * s,
            position: 'relative',
          }}
        >
          {/* Windshield */}
          <View
            style={{
              position: 'absolute',
              top: 1.5 * s,
              right: 1.5 * s,
              width: 3 * s,
              height: 3 * s,
              borderTopWidth: 1.2 * s,
              borderRightWidth: 1.2 * s,
              borderColor: color,
              borderTopRightRadius: 2 * s,
            }}
          />
        </View>
      </View>
      {/* Wheels */}
      <View style={{ flexDirection: 'row', width: 17 * s, justifyContent: 'space-between', marginTop: -2 * s }}>
        <View
          style={{
            width: 4 * s,
            height: 4 * s,
            borderRadius: 2 * s,
            backgroundColor: color,
          }}
        />
        <View
          style={{
            width: 4 * s,
            height: 4 * s,
            borderRadius: 2 * s,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
};

// ─── 3. Credit Card Icon (Wholesale Wallet) ───
export const DrawerWalletIcon: React.FC<DrawerIconProps> = ({ color = '#d97706', size = 20 }) => {
  const s = size / 20;
  return (
    <View
      style={[
        styles.center,
        {
          width: 20 * s,
          height: 14 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          borderRadius: 3.5 * s,
          paddingTop: 2.5 * s,
        },
      ]}
    >
      {/* Magnetic stripe */}
      <View
        style={{
          width: 17 * s,
          height: 2.5 * s,
          backgroundColor: color,
          borderRadius: 1 * s,
        }}
      />
    </View>
  );
};

// ─── 4. Bar Chart Analytics Icon (Wholesale Analytics) ───
export const DrawerAnalyticsIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View
      style={{
        width: 18 * s,
        height: 16 * s,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        paddingHorizontal: 1 * s,
      }}
    >
      {/* Bar 1 (Short) */}
      <View style={{ width: 3 * s, height: 7 * s, backgroundColor: color, borderRadius: 1.5 * s }} />
      {/* Bar 2 (Tall) */}
      <View style={{ width: 3 * s, height: 15 * s, backgroundColor: color, borderRadius: 1.5 * s }} />
      {/* Bar 3 (Medium) */}
      <View style={{ width: 3 * s, height: 11 * s, backgroundColor: color, borderRadius: 1.5 * s }} />
    </View>
  );
};

// ─── 5. Shield Check Icon (Refund Status & Tracking) ───
export const DrawerShieldCheckIcon: React.FC<DrawerIconProps> = ({ color = '#059669', size = 20 }) => {
  const s = size / 20;
  return (
    <View
      style={[
        styles.center,
        {
          width: 17 * s,
          height: 19 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          borderTopLeftRadius: 8.5 * s,
          borderTopRightRadius: 8.5 * s,
          borderBottomLeftRadius: 10 * s,
          borderBottomRightRadius: 10 * s,
        },
      ]}
    >
      {/* Checkmark inside */}
      <View style={{ transform: [{ rotate: '45deg' }, { translateY: -1 * s }] }}>
        <View style={{ width: 3 * s, height: 6 * s, borderBottomWidth: 1.6 * s, borderRightWidth: 1.6 * s, borderColor: color }} />
      </View>
    </View>
  );
};

// ─── 6. User Outline Icon (Professional Information) ───
export const DrawerUserIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      {/* Head */}
      <View
        style={{
          width: 7.5 * s,
          height: 7.5 * s,
          borderRadius: 4 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          marginBottom: 2 * s,
        }}
      />
      {/* Torso Arc */}
      <View
        style={{
          width: 15 * s,
          height: 6 * s,
          borderTopLeftRadius: 7 * s,
          borderTopRightRadius: 7 * s,
          borderWidth: 1.6 * s,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
    </View>
  );
};

// ─── 7. Lock Icon (Active Sessions & Privacy Policy) ───
export const DrawerLockIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      {/* Shackle */}
      <View
        style={{
          width: 9 * s,
          height: 7 * s,
          borderTopLeftRadius: 4.5 * s,
          borderTopRightRadius: 4.5 * s,
          borderWidth: 1.6 * s,
          borderBottomWidth: 0,
          borderColor: color,
          marginBottom: -1 * s,
        }}
      />
      {/* Body */}
      <View
        style={{
          width: 14 * s,
          height: 10 * s,
          borderRadius: 2.5 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Keyhole dot */}
        <View style={{ width: 2 * s, height: 2.5 * s, backgroundColor: color, borderRadius: 1 * s }} />
      </View>
    </View>
  );
};

// ─── 8. Location Pin Icon (Delivery Address) ───
export const DrawerLocationIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      {/* Teardrop dome */}
      <View
        style={[
          styles.center,
          {
            width: 13 * s,
            height: 13 * s,
            borderRadius: 6.5 * s,
            borderWidth: 1.6 * s,
            borderColor: color,
          },
        ]}
      >
        {/* Center dot */}
        <View style={{ width: 3.5 * s, height: 3.5 * s, borderRadius: 2 * s, backgroundColor: color }} />
      </View>
      {/* Bottom point */}
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: 3 * s,
          borderRightWidth: 3 * s,
          borderTopWidth: 4 * s,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderTopColor: color,
          marginTop: -1.5 * s,
        }}
      />
    </View>
  );
};

// ─── 9. Bell Icon (Notifications) ───
export const DrawerBellIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      {/* Bell Dome */}
      <View
        style={{
          width: 12 * s,
          height: 10 * s,
          borderTopLeftRadius: 6 * s,
          borderTopRightRadius: 6 * s,
          borderWidth: 1.6 * s,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
      {/* Flared Rim */}
      <View
        style={{
          width: 15 * s,
          height: 2 * s,
          backgroundColor: color,
          borderRadius: 1 * s,
        }}
      />
      {/* Clapper dot */}
      <View
        style={{
          width: 3 * s,
          height: 2 * s,
          backgroundColor: color,
          borderBottomLeftRadius: 1.5 * s,
          borderBottomRightRadius: 1.5 * s,
        }}
      />
    </View>
  );
};

// ─── 10. Appearance / Theme Swatches Icon (Appearance) ───
export const DrawerAppearanceIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      {/* Overlapping rounded swatches */}
      <View
        style={{
          width: 14 * s,
          height: 14 * s,
          borderRadius: 4 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Contrast half */}
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 6 * s,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
};

// ─── 11. Robot Icon (Ashirwad AI Chatbot) ───
export const DrawerRobotIcon: React.FC<DrawerIconProps> = ({ color = '#ea580c', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 20 * s, height: 20 * s }]}>
      {/* Antenna */}
      <View style={{ width: 1.5 * s, height: 3 * s, backgroundColor: color }} />
      <View style={{ width: 3 * s, height: 3 * s, borderRadius: 1.5 * s, backgroundColor: color, marginTop: -4.5 * s, marginBottom: 1.5 * s }} />
      {/* Robot Head */}
      <View
        style={{
          width: 15 * s,
          height: 11 * s,
          borderRadius: 3.5 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-around',
          paddingHorizontal: 2 * s,
        }}
      >
        {/* Left eye */}
        <View style={{ width: 2.5 * s, height: 2.5 * s, borderRadius: 1.5 * s, backgroundColor: color }} />
        {/* Right eye */}
        <View style={{ width: 2.5 * s, height: 2.5 * s, borderRadius: 1.5 * s, backgroundColor: color }} />
      </View>
    </View>
  );
};

// ─── 12. Support Ticket Icon (Raise Support Ticket) ───
export const DrawerTicketIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View
      style={[
        styles.center,
        {
          width: 18 * s,
          height: 12 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          borderRadius: 3 * s,
          borderStyle: 'dashed',
        },
      ]}
    >
      <View style={{ width: 6 * s, height: 1.6 * s, backgroundColor: color, borderRadius: 1 * s }} />
    </View>
  );
};

// ─── 13. Chat Bubble Icon (Ticket Chat Assistance) ───
export const DrawerChatIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      <View
        style={[
          styles.center,
          {
            width: 16 * s,
            height: 12 * s,
            borderWidth: 1.6 * s,
            borderColor: color,
            borderRadius: 6 * s,
            flexDirection: 'row',
            gap: 2 * s,
          },
        ]}
      >
        <View style={{ width: 2 * s, height: 2 * s, borderRadius: 1 * s, backgroundColor: color }} />
        <View style={{ width: 2 * s, height: 2 * s, borderRadius: 1 * s, backgroundColor: color }} />
        <View style={{ width: 2 * s, height: 2 * s, borderRadius: 1 * s, backgroundColor: color }} />
      </View>
      {/* Pointer */}
      <View
        style={{
          width: 0,
          height: 0,
          borderTopWidth: 3 * s,
          borderRightWidth: 3 * s,
          borderTopColor: color,
          borderRightColor: 'transparent',
          alignSelf: 'flex-start',
          marginLeft: 4 * s,
          marginTop: -1 * s,
        }}
      />
    </View>
  );
};

// ─── 14. Email Envelope Icon (Email Support Desk) ───
export const DrawerMailIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View
      style={[
        styles.center,
        {
          width: 18 * s,
          height: 13 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          borderRadius: 2.5 * s,
          position: 'relative',
        },
      ]}
    >
      {/* Envelope flap lines */}
      <View
        style={{
          width: 10 * s,
          height: 5 * s,
          borderBottomWidth: 1.4 * s,
          borderRightWidth: 1.4 * s,
          borderColor: color,
          transform: [{ rotate: '45deg' }, { translateY: -2 * s }],
        }}
      />
    </View>
  );
};

// ─── 15. Document Icon (Terms & Conditions) ───
export const DrawerDocumentIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View
      style={{
        width: 14 * s,
        height: 18 * s,
        borderWidth: 1.6 * s,
        borderColor: color,
        borderRadius: 2.5 * s,
        padding: 2.5 * s,
        justifyContent: 'space-around',
      }}
    >
      <View style={{ width: 7 * s, height: 1.5 * s, backgroundColor: color, borderRadius: 1 * s }} />
      <View style={{ width: 8 * s, height: 1.5 * s, backgroundColor: color, borderRadius: 1 * s }} />
      <View style={{ width: 5 * s, height: 1.5 * s, backgroundColor: color, borderRadius: 1 * s }} />
    </View>
  );
};

// ─── 16. Return / Cycle Icon (Return & Refund Policy) ───
export const DrawerReturnIcon: React.FC<DrawerIconProps> = ({ color = '#334155', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      <View
        style={{
          width: 14 * s,
          height: 14 * s,
          borderRadius: 7 * s,
          borderWidth: 1.6 * s,
          borderColor: color,
          borderTopColor: 'transparent',
        }}
      />
      {/* Arrow head */}
      <View
        style={{
          position: 'absolute',
          top: 1 * s,
          right: 3 * s,
          width: 0,
          height: 0,
          borderLeftWidth: 3 * s,
          borderRightWidth: 3 * s,
          borderBottomWidth: 4 * s,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderBottomColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
};

// ─── 17. Logout / Exit Icon (Sign Out of Account) ───
export const DrawerLogoutIcon: React.FC<DrawerIconProps> = ({ color = '#dc2626', size = 20 }) => {
  const s = size / 20;
  return (
    <View style={[styles.center, { width: 18 * s, height: 18 * s }]}>
      {/* Door frame */}
      <View
        style={{
          width: 12 * s,
          height: 15 * s,
          borderWidth: 1.6 * s,
          borderRightWidth: 0,
          borderColor: color,
          borderTopLeftRadius: 2 * s,
          borderBottomLeftRadius: 2 * s,
        }}
      />
      {/* Exit Arrow */}
      <View
        style={{
          position: 'absolute',
          right: 0,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View style={{ width: 6 * s, height: 1.6 * s, backgroundColor: color }} />
        <View
          style={{
            width: 0,
            height: 0,
            borderTopWidth: 3 * s,
            borderBottomWidth: 3 * s,
            borderLeftWidth: 4 * s,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
            borderLeftColor: color,
            marginLeft: -1 * s,
          }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
