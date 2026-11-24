import React, { useRef, useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView,
  Linking,
} from 'react-native';
import { API_BASE_URL } from '@ashirwad/api';

type WebViewMessageEvent = any;
let WebView: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  WebView = require('react-native-webview').WebView;
} catch (e) {
  WebView = null;
}

export interface RazorpayPaymentSuccessData {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayPaymentErrorData {
  code?: string;
  description?: string;
  reason?: string;
  step?: string;
  source?: string;
}

export interface RazorpayModalOptions {
  key: string;
  amount: number; // in paise
  currency?: string;
  name?: string;
  description?: string;
  image?: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
    backdrop_color?: string;
    hide_topbar?: boolean;
  };
  method?: Record<string, boolean>;
  callback_url?: string;
  config?: any;
}

interface AshirwadRazorpayModalProps {
  visible: boolean;
  options: RazorpayModalOptions | null;
  onSuccess: (data: RazorpayPaymentSuccessData) => void;
  onError: (error: RazorpayPaymentErrorData) => void;
  onDismiss: () => void;
}

export const AshirwadRazorpayModal: React.FC<AshirwadRazorpayModalProps> = ({
  visible,
  options,
  onSuccess,
  onError,
  onDismiss,
}) => {
  const webViewRef = useRef<any>(null);
  const [loadingScript, setLoadingScript] = useState(true);

  useEffect(() => {
    if (visible) {
      setLoadingScript(true);
    }
  }, [visible, options?.order_id]);

  if (!visible || !options) {
    return null;
  }

  // Exact brand saffron matching the website
  const primaryColor = options.theme?.color || '#ff671f';

  // Construct official Razorpay options JSON matching website configuration EXACTLY (modal in-page handler mode, no external redirect)
  const razorpayConfig = {
    key: options.key,
    amount: options.amount,
    currency: options.currency || 'INR',
    name: options.name || 'Ashirwad Enterprises',
    description: options.description || 'Official Commercial Wholesale Order Payment',
    image: options.image || 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
    order_id: options.order_id,
    prefill: {
      name: options.prefill?.name || '',
      email: options.prefill?.email || '',
      contact: options.prefill?.contact || '',
    },
    notes: options.notes || {
      distributor: 'Ashirwad Enterprises',
      network: 'Authorized Commercial Network',
    },
    method: options.method || {
      upi: true,
      card: true,
      netbanking: true,
      wallet: false,
      paylater: false,
      emi: false,
    },
    theme: {
      color: primaryColor,
      backdrop_color: options.theme?.backdrop_color || 'rgba(0,0,0,0.6)',
      hide_topbar: false,
    },
    retry: { enabled: false },
    config: options.config,
  };

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Ashirwad Enterprises - Official Checkout</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .container {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      text-align: center;
    }
    .spinner-ring {
      width: 44px;
      height: 44px;
      border: 3.5px solid #e2e8f0;
      border-top-color: ${primaryColor};
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin-bottom: 16px;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .title {
      font-size: 16px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .subtitle {
      font-size: 13px;
      color: #64748b;
    }
  </style>
  <script>
    // Intercept window.open so bank portal and OTP redirects navigate inside this WebView
    var _origOpen = window.open;
    window.open = function(url) {
      if (url) {
        window.location.href = url;
        return window;
      }
      return _origOpen ? _origOpen.apply(window, arguments) : window;
    };
  </script>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <div class="container" id="fallbackLoader">
    <div class="spinner-ring"></div>
    <div class="title">Ashirwad Enterprises</div>
    <div class="subtitle">Opening Official Razorpay Gateway...</div>
  </div>

  <script>
    function post(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    // Capture postMessage events from Razorpay iframe if dispatched
    window.addEventListener('message', function(e) {
      try {
        var data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (data && data.razorpay_payment_id) {
          post({
            event: 'SUCCESS',
            data: {
              razorpay_payment_id: data.razorpay_payment_id,
              razorpay_order_id: data.razorpay_order_id || '${options.order_id}',
              razorpay_signature: data.razorpay_signature || ''
            }
          });
        }
      } catch(_) {}
    });

    function initRazorpay() {
      if (typeof window.Razorpay === 'undefined') {
        post({
          event: 'FAILED',
          error: { description: 'Razorpay payment SDK failed to load. Please check your internet connection.' }
        });
        return;
      }

      try {
        var baseOpts = ${JSON.stringify(razorpayConfig)};
        baseOpts.modal = {
          confirm_close: true,
          ondismiss: function () {
            post({ event: 'DISMISSED' });
          }
        };

        baseOpts.handler = function (response) {
          post({
            event: 'SUCCESS',
            data: {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            }
          });
        };

        var rzp = new window.Razorpay(baseOpts);
        rzp.on('payment.failed', function (resp) {
          post({
            event: 'FAILED',
            error: resp.error || { description: 'Payment could not be completed' }
          });
        });

        rzp.open();

        setTimeout(function() {
          var el = document.getElementById('fallbackLoader');
          if (el) el.style.display = 'none';
        }, 1200);

      } catch (err) {
        post({
          event: 'FAILED',
          error: { description: err.message || 'Payment initiation failed' }
        });
      }
    }

    if (document.readyState === 'complete') {
      initRazorpay();
    } else {
      window.addEventListener('load', initRazorpay);
    }
  </script>
</body>
</html>`;

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      if (payload.event === 'SUCCESS' && payload.data) {
        onSuccess(payload.data);
      } else if (payload.event === 'DISMISSED') {
        onDismiss();
      } else if (payload.event === 'FAILED') {
        onError(payload.error || { description: 'Payment failed' });
      }
    } catch (err) {
      console.warn('[AshirwadRazorpayModal] Message parsing error:', err);
    }
  };

  const handleConfirmClose = () => {
    Alert.alert(
      'Cancel Payment?',
      'Are you sure you want to cancel? No money will be deducted and your transaction will not be processed.',
      [
        { text: 'Continue Payment', style: 'cancel' },
        {
          text: 'Cancel Payment',
          style: 'destructive',
          onPress: onDismiss,
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={handleConfirmClose}
    >
      <SafeAreaView style={styles.safeContainer}>
        {/* Subtle iOS sheet handle */}
        <View style={styles.sheetHandleRow}>
          <View style={styles.sheetHandle} />
        </View>

        {/* WebView: Clean edge-to-edge Razorpay modal matching website */}
        <View style={styles.webviewWrapper}>
          {WebView ? (
            React.createElement(WebView as any, {
              ref: webViewRef,
              originWhitelist: ['*'],
              source: {
                html: htmlContent,
                baseUrl: 'https://pepsico-frontend.vercel.app',
              },
              javaScriptEnabled: true,
              domStorageEnabled: true,
              javaScriptCanOpenWindowsAutomatically: true,
              setSupportMultipleWindows: false,
              thirdPartyCookiesEnabled: true,
              sharedCookiesEnabled: true,
              allowsInlineMediaPlayback: true,
              mediaPlaybackRequiresUserAction: false,
              userAgent:
                Platform.OS === 'ios'
                  ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
                  : 'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
              startInLoadingState: true,
              renderLoading: () => (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" color={primaryColor} />
                  <Text style={styles.loadingText}>Opening Razorpay Checkout...</Text>
                </View>
              ),
              onLoadEnd: () => setLoadingScript(false),
              onMessage: handleMessage,
              onShouldStartLoadWithRequest: (request: any) => {
                const url = request.url;
                const lower = url.toLowerCase();

                // 1. External UPI payment intent apps (PhonePe, GPay, Paytm, BHIM, Cred, etc.)
                const isUpi =
                  lower.startsWith('upi:') ||
                  lower.startsWith('phonepe:') ||
                  lower.startsWith('paytmmp:') ||
                  lower.startsWith('gpay:') ||
                  lower.startsWith('tez:') ||
                  lower.startsWith('bhim:') ||
                  lower.startsWith('cred:') ||
                  lower.startsWith('amazonpay:') ||
                  lower.startsWith('whatsapp:');

                if (isUpi) {
                  Linking.openURL(url).catch(() => {
                    Alert.alert('UPI App Not Found', 'Please choose Card or Netbanking.');
                  });
                  return false;
                }

                // 2. Fallback parameter extraction if any bank or 3DS flow navigates with payment credentials
                if (lower.includes('razorpay_payment_id') || lower.includes('razorpay_signature')) {
                  const matchPayment = url.match(/[?&#]razorpay_payment_id=([^&#]+)/);
                  const matchOrder = url.match(/[?&#]razorpay_order_id=([^&#]+)/);
                  const matchSig = url.match(/[?&#]razorpay_signature=([^&#]+)/);
                  if (matchPayment) {
                    onSuccess({
                      razorpay_payment_id: decodeURIComponent(matchPayment[1]),
                      razorpay_order_id: matchOrder ? decodeURIComponent(matchOrder[1]) : (options.order_id || ''),
                      razorpay_signature: matchSig ? decodeURIComponent(matchSig[1]) : '',
                    });
                    return false;
                  }
                }

                // 3. Block attempts to navigate to unconfigured callback URLs
                if (lower.includes('/razorpay-callback')) {
                  return false;
                }

                return true;
              },
              style: styles.webview,
            })
          ) : (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={primaryColor} />
              <Text style={styles.loadingText}>Initializing secure payment link…</Text>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  sheetHandleRow: {
    alignItems: 'center',
    paddingVertical: 8,
    backgroundColor: '#ffffff',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#cbd5e1',
  },
  webviewWrapper: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  webview: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
});
export default AshirwadRazorpayModal;
