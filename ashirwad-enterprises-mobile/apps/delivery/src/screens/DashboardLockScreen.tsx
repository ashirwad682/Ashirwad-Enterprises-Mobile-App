import React from 'react';
import { View, StyleSheet } from 'react-native';
import { DashboardBlockLockModal } from '../components/DashboardBlockLockModal';

export { DashboardBlockLockModal };

export const DashboardLockScreen: React.FC<{
  unsettledAmount: number;
  blockTime?: string;
  partnerId: string;
  todayIst?: string;
  onRefresh?: () => void;
  onUnlock?: () => void;
}> = ({
  unsettledAmount,
  blockTime = '17:30',
  partnerId,
  todayIst,
  onRefresh,
  onUnlock,
}) => {
  return (
    <View style={styles.container}>
      <DashboardBlockLockModal
        isBlocked={true}
        blockTime={blockTime}
        partnerId={partnerId}
        unsettledAmount={unsettledAmount}
        todayIst={todayIst}
        onUnlock={() => {
          onUnlock?.();
          onRefresh?.();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
});
