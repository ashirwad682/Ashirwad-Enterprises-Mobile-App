import React from 'react';
import { Modal } from 'react-native';
import {
  AshirwadChatbotView,
  ChatProductItem,
  ChatOrderItem,
  ChatMessage,
  ChatSourceItem,
  MatchedSettingItem,
  PremiumDataItem,
  formatDisplayOrderId,
} from './AshirwadChatbotView';

export type {
  ChatProductItem,
  ChatOrderItem,
  ChatMessage,
  ChatSourceItem,
  MatchedSettingItem,
  PremiumDataItem,
};

export { formatDisplayOrderId };

export interface AshirwadChatbotModalProps {
  visible: boolean;
  onClose: () => void;
  navigation: any;
  cartItems?: any[];
  cartTotal?: number;
  onAddToCart?: (product: any, qty: number, slab?: any) => void;
}

export const AshirwadChatbotModal: React.FC<AshirwadChatbotModalProps> = ({
  visible,
  onClose,
  navigation,
  cartItems = [],
  cartTotal = 0,
  onAddToCart,
}) => {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <AshirwadChatbotView
        isModal={true}
        onClose={onClose}
        navigation={navigation}
        cartItems={cartItems}
        cartTotal={cartTotal}
        onAddToCart={onAddToCart}
      />
    </Modal>
  );
};
