import React from 'react';
import { LegalPolicyKey, LegalPageNavProps } from '../components/LegalPolicyPageLayout';
import { TermsConditionsScreen } from './TermsConditionsScreen';
import { PrivacyPolicyScreen } from './PrivacyPolicyScreen';
import { ShippingPolicyScreen } from './ShippingPolicyScreen';
import { ReturnRefundPolicyScreen } from './ReturnRefundPolicyScreen';

export const LegalPolicyScreen: React.FC<
  LegalPageNavProps & {
    route?: { params?: { policy?: LegalPolicyKey } };
  }
> = ({ route, ...navProps }) => {
  const activePolicy: LegalPolicyKey = route?.params?.policy || 'terms';

  switch (activePolicy) {
    case 'privacy':
      return <PrivacyPolicyScreen {...navProps} />;
    case 'shipping':
      return <ShippingPolicyScreen {...navProps} />;
    case 'refund':
      return <ReturnRefundPolicyScreen {...navProps} />;
    case 'terms':
    default:
      return <TermsConditionsScreen {...navProps} />;
  }
};
