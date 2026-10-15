import React from 'react';
import { View, StyleSheet } from 'react-native';
import { AshirwadChatbotView } from '../components/AshirwadChatbotView';

export interface ChatbotScreenProps {
  navigation?: any;
  cartItems?: any[];
  cartTotal?: number;
  onAddToCart?: (product: any, qty: number, slab?: any) => void;
}

export const ChatbotScreen: React.FC<ChatbotScreenProps> = ({
  navigation,
  cartItems = [],
  cartTotal = 0,
  onAddToCart,
}) => {
  return (
    <View style={styles.container}>
      <AshirwadChatbotView
        isModal={false}
        navigation={navigation}
        cartItems={cartItems}
        cartTotal={cartTotal}
        onAddToCart={onAddToCart}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});
