import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  StyleProp,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';

// ==================== LIQUID GLASS BACKGROUND ====================
export const AshirwadLiquidBackground: React.FC<{
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => {
  const { theme } = useTheme();

  return (
    <View style={[{ flex: 1, backgroundColor: theme.background, position: 'relative' }, style]}>
      {/* ✦ Liquid Glass Ambient Luminous Blooms (Floating brand light underneath translucent glass) */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -40,
          left: -30,
          width: 280,
          height: 280,
          borderRadius: 140,
          backgroundColor: theme.ambientGlow,
          opacity: 0.9,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 240,
          right: -40,
          width: 260,
          height: 260,
          borderRadius: 130,
          backgroundColor: theme.ambientAzure,
          opacity: 0.85,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 100,
          left: 20,
          width: 300,
          height: 300,
          borderRadius: 150,
          backgroundColor: theme.ambientAmber,
          opacity: 0.8,
        }}
      />
      {children}
    </View>
  );
};

// ==================== BUTTON ====================
export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'gold' | 'glass';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: React.ReactNode;
}

export const AshirwadButton: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  textStyle,
  icon,
}) => {
  const { theme, isDark } = useTheme();

  let bg: string = theme.primary;
  let textColor = '#ffffff';
  let border = 'transparent';
  let showSpecular = true;

  if (variant === 'secondary') {
    bg = BrandColors.navy;
  } else if (variant === 'outline') {
    bg = 'transparent';
    border = theme.primary;
    textColor = theme.primary;
    showSpecular = false;
  } else if (variant === 'danger') {
    bg = theme.danger;
  } else if (variant === 'gold') {
    bg = BrandColors.amber;
    textColor = '#78350f';
  } else if (variant === 'glass') {
    bg = theme.glassInteractive;
    border = theme.glassBorder;
    textColor = theme.textPrimary;
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.82}
      style={[
        styles.button,
        {
          backgroundColor: bg,
          borderColor: border,
          borderWidth: variant === 'outline' ? 1.5 : (variant === 'glass' ? 1.2 : 0),
          opacity: disabled ? 0.45 : 1,
          shadowColor: variant === 'glass' ? theme.glassShadowColor : bg,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: isDark ? 0.35 : 0.18,
          shadowRadius: 10,
          elevation: 4,
          position: 'relative',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {/* Specular top sheen */}
      {showSpecular && !disabled && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 12,
            right: 12,
            height: 1.5,
            backgroundColor: 'rgba(255, 255, 255, 0.45)',
            borderRadius: 1,
          }}
        />
      )}
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.buttonContent}>
          {icon && <View style={styles.buttonIcon}>{icon}</View>}
          <Text style={[styles.buttonText, { color: textColor }, textStyle]}>
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

// ==================== CARD ====================
export interface CardProps {
  children?: React.ReactNode;
  key?: any;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'elevated' | 'glass' | 'deep' | 'interactive';
  onPress?: () => void;
  noSpecular?: boolean;
}

export const AshirwadCard: React.FC<CardProps> = ({
  children,
  style,
  variant = 'default',
  onPress,
  noSpecular = false,
}) => {
  const { theme, isDark } = useTheme();

  // Multi-tier Liquid Glass materials:
  // Background -> Deep Glass -> Standard Glass -> Elevated Glass -> Interactive Glass
  let bg = theme.glassStandard;
  let borderColor = theme.glassBorder;
  let shadowOpacity = isDark ? 0.32 : 0.07;
  let shadowRadius = 14;
  let elevation = 3;

  if (variant === 'deep') {
    bg = theme.glassDeep;
    borderColor = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.50)';
    shadowOpacity = isDark ? 0.18 : 0.04;
    shadowRadius = 8;
    elevation = 1;
  } else if (variant === 'elevated' || variant === 'glass') {
    bg = theme.glassElevated;
    borderColor = theme.glassBorder;
    shadowOpacity = isDark ? 0.38 : 0.10;
    shadowRadius = 18;
    elevation = 5;
  } else if (variant === 'interactive') {
    bg = theme.glassInteractive;
    borderColor = theme.primary;
    shadowOpacity = isDark ? 0.42 : 0.14;
    shadowRadius = 20;
    elevation = 6;
  }

  const cardStyle: ViewStyle = {
    backgroundColor: bg,
    borderColor,
    borderWidth: 1.2,
    borderRadius: 20,
    padding: 16,
    shadowColor: theme.glassShadowColor || '#000000',
    shadowOffset: { width: 0, height: variant === 'elevated' ? 6 : 3 },
    shadowOpacity,
    shadowRadius,
    elevation,
    position: 'relative',
    overflow: 'hidden',
  };

  const cardBody = (
    <>
      {!noSpecular && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 18,
            right: 18,
            height: 1.5,
            backgroundColor: theme.glassSpecular,
            borderRadius: 1,
            opacity: isDark ? 0.55 : 0.95,
          }}
        />
      )}
      {children}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.84} onPress={onPress} style={[cardStyle, style]}>
        {cardBody}
      </TouchableOpacity>
    );
  }

  return <View style={[cardStyle, style]}>{cardBody}</View>;
};

// ==================== BADGE ====================
export interface BadgeProps {
  label: string;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'premium';
  style?: ViewStyle;
}

export const AshirwadBadge: React.FC<BadgeProps> = ({
  label,
  variant = 'info',
  style,
}) => {
  const { isDark } = useTheme();

  let bg = isDark ? 'rgba(30, 58, 138, 0.45)' : 'rgba(239, 246, 255, 0.85)';
  let text = isDark ? '#93c5fd' : '#1d4ed8';
  let border = isDark ? 'rgba(96, 165, 250, 0.35)' : 'rgba(147, 197, 253, 0.65)';

  if (variant === 'success') {
    bg = isDark ? 'rgba(6, 78, 59, 0.45)' : 'rgba(236, 253, 245, 0.85)';
    text = isDark ? '#6ee7b7' : '#046a38';
    border = isDark ? 'rgba(52, 211, 153, 0.35)' : 'rgba(110, 231, 183, 0.65)';
  } else if (variant === 'warning') {
    bg = isDark ? 'rgba(120, 53, 15, 0.45)' : 'rgba(255, 251, 235, 0.85)';
    text = isDark ? '#fcd34d' : '#b45309';
    border = isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(252, 211, 77, 0.65)';
  } else if (variant === 'danger') {
    bg = isDark ? 'rgba(127, 29, 29, 0.45)' : 'rgba(254, 242, 242, 0.85)';
    text = isDark ? '#fca5a5' : '#b91c1c';
    border = isDark ? 'rgba(248, 113, 113, 0.35)' : 'rgba(252, 165, 165, 0.65)';
  } else if (variant === 'premium') {
    bg = isDark ? 'rgba(120, 53, 15, 0.55)' : 'rgba(254, 243, 199, 0.88)';
    text = isDark ? '#fde68a' : '#92400e';
    border = isDark ? 'rgba(245, 158, 11, 0.45)' : 'rgba(253, 230, 138, 0.85)';
  }

  return (
    <View style={[styles.badge, { backgroundColor: bg, borderColor: border, borderWidth: 1 }, style]}>
      <Text style={[styles.badgeText, { color: text }]}>{label}</Text>
    </View>
  );
};

// ==================== INPUT ====================
export interface InputProps {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  error?: string;
  style?: ViewStyle;
}

export const AshirwadInput: React.FC<InputProps> = ({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  keyboardType = 'default',
  error,
  style,
}) => {
  const { theme, isDark } = useTheme();

  return (
    <View style={[styles.inputContainer, style]}>
      {label && (
        <Text style={[styles.inputLabel, { color: isDark ? '#cbd5e1' : '#334155' }]}>
          {label}
        </Text>
      )}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        style={[
          styles.input,
          {
            backgroundColor: theme.glassStandard,
            borderColor: error ? theme.danger : theme.glassBorder,
            color: theme.textPrimary,
            shadowColor: theme.glassShadowColor,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: isDark ? 0.2 : 0.04,
            shadowRadius: 6,
            elevation: 2,
          },
        ]}
      />
      {error && (
        <Text style={[styles.inputError, { color: theme.danger }]}>
          {error}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 50,
    paddingHorizontal: 22,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonIcon: {
    marginRight: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 7,
    letterSpacing: -0.1,
  },
  input: {
    borderWidth: 1.2,
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 48,
    fontSize: 15,
  },
  inputError: {
    fontSize: 12,
    marginTop: 5,
    fontWeight: '600',
  },
});
