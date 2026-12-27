import React, { useRef, useEffect } from 'react';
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
  TouchableOpacity,
} from 'react-native';
import { API_BASE_URL, PRODUCTION_API_URL } from '@ashirwad/api';
import { suppressNextAppLock } from '@ashirwad/auth';
import { useAndroidSystemInsets } from '../utils/responsive';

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
  redirect?: boolean;
  config?: any;
}

interface AshirwadRazorpayModalProps {
  visible: boolean;
  options: RazorpayModalOptions | null;
  onSuccess: (data: RazorpayPaymentSuccessData) => void;
  onError: (error: RazorpayPaymentErrorData) => void;
  onDismiss: () => void;
}

function extractRazorpayParamsFromUrl(
  url: string,
  fallbackOrderId?: string
): RazorpayPaymentSuccessData | null {
  const lower = url.toLowerCase();
  if (!lower.includes('razorpay_payment_id')) return null;
  const matchPayment = url.match(/[?&#]razorpay_payment_id=([^&#]+)/);
  if (!matchPayment?.[1]) return null;
  const matchOrder = url.match(/[?&#]razorpay_order_id=([^&#]+)/);
  const matchSig = url.match(/[?&#]razorpay_signature=([^&#]+)/);
  if (!matchSig?.[1] && !lower.includes('razorpay_callback')) return null;
  return {
    razorpay_payment_id: decodeURIComponent(matchPayment[1]),
    razorpay_order_id: matchOrder?.[1] ? decodeURIComponent(matchOrder[1]) : (fallbackOrderId || ''),
    razorpay_signature: matchSig?.[1] ? decodeURIComponent(matchSig[1]) : '',
  };
}

function buildAndroidExternalUrlCandidates(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  const candidates: string[] = [];
  const pushUnique = (u?: string | null) => {
    const clean = (u || '').trim();
    if (clean && !candidates.includes(clean)) candidates.push(clean);
  };

  if (trimmed.toLowerCase().startsWith('intent:')) {
    const schemeMatch = trimmed.match(/#Intent;[^]*?scheme=([^;]+);/i);
    const fallbackMatch = trimmed.match(/S\.browser_fallback_url=([^;]+)/i);
    const targetScheme = (schemeMatch?.[1] || 'upi').trim();
    const beforeIntent = trimmed.split('#Intent;')[0];
    const pathAfterScheme = beforeIntent.replace(/^intent:\/\//i, '').replace(/^intent:/i, '');
    const normalizedPath = pathAfterScheme.replace(/^\/+/, '');

    if (targetScheme.toLowerCase() === 'tez' && !/^upi\//i.test(normalizedPath)) {
      pushUnique(`tez://upi/${normalizedPath}`);
    }
    pushUnique(`${targetScheme}://${normalizedPath}`);
    if (targetScheme.toLowerCase() !== 'upi' && normalizedPath.includes('pa=')) {
      pushUnique(`upi://${normalizedPath}`);
    }
    if (fallbackMatch?.[1]) {
      try {
        const fb = decodeURIComponent(fallbackMatch[1]);
        if (/^https?:/i.test(fb)) pushUnique(fb);
      } catch (_) {}
    }
    return candidates;
  }

  pushUnique(trimmed);
  const qIndex = trimmed.indexOf('?');
  if (!trimmed.toLowerCase().startsWith('upi:') && qIndex > 0 && trimmed.includes('pa=')) {
    pushUnique(`upi://pay${trimmed.slice(qIndex)}`);
  }
  return candidates;
}

async function openExternalAndroidPaymentUrl(rawUrl: string): Promise<void> {
  suppressNextAppLock(180000);
  const candidates = buildAndroidExternalUrlCandidates(rawUrl);
  for (const candidate of candidates) {
    try {
      await Linking.openURL(candidate);
      return;
    } catch (_) {}
  }
  Alert.alert(
    'UPI App Not Found',
    'Could not open this UPI app on your device. Please enter your UPI ID directly or choose Card / Netbanking.'
  );
}

function isNonHttpExternalScheme(url: string): boolean {
  const lower = url.trim().toLowerCase();
  if (!lower) return false;
  return !(
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('about:') ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('file:')
  );
}

function normalizeExternalUpiUrl(url: string): string {
  if (!url.toLowerCase().startsWith('intent:')) {
    return url;
  }
  const schemeMatch = url.match(/#Intent;[^]*?scheme=([^;]+);/i);
  const targetScheme = schemeMatch?.[1] || 'upi';
  const beforeIntent = url.split('#Intent;')[0];
  return beforeIntent.replace(/^intent:/i, `${targetScheme}:`);
}

function isExternalUpiScheme(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.startsWith('upi:') ||
    lower.startsWith('intent:') ||
    lower.startsWith('phonepe:') ||
    lower.startsWith('ppe:') ||
    lower.startsWith('paytmmp:') ||
    lower.startsWith('paytm:') ||
    lower.startsWith('gpay:') ||
    lower.startsWith('tez:') ||
    lower.startsWith('bhim:') ||
    lower.startsWith('cred:') ||
    lower.startsWith('amazonpay:') ||
    lower.startsWith('mobikwik:') ||
    lower.startsWith('freecharge:') ||
    lower.startsWith('slice-upi:') ||
    lower.startsWith('myairtel:') ||
    lower.startsWith('whatsapp:')
  );
}

export const AshirwadRazorpayModal: React.FC<AshirwadRazorpayModalProps> = ({
  visible,
  options,
  onSuccess,
  onError,
  onDismiss,
}) => {
  const webViewRef = useRef<any>(null);
  const hasSettledRef = useRef(false);
  const androidInsets = useAndroidSystemInsets();

  useEffect(() => {
    if (visible) {
      hasSettledRef.current = false;
    }
  }, [visible, options?.order_id]);

  if (!visible || !options) {
    return null;
  }

  const isAndroid = Platform.OS === 'android';
  const primaryColor = options.theme?.color || '#ff671f';
  const backendOrigin = (API_BASE_URL || PRODUCTION_API_URL || 'https://pepsico-backend.vercel.app').replace(/\/$/, '');
  const resolvedCallbackUrl = options.callback_url || `${backendOrigin}/api/payments/razorpay-callback`;

  const sanitizedAndroidContact = (() => {
    const raw = String(options.prefill?.contact || '').trim();
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : '';
  })();

  const androidHiddenMethods = (() => {
    if (!options.method || options.config?.display?.hide) return null;
    const hideList = Object.entries(options.method)
      .filter(([, enabled]) => enabled === false)
      .map(([methodName]) => ({ method: methodName }));
    return hideList.length > 0
      ? { display: { hide: hideList, preferences: { show_default_blocks: true } } }
      : null;
  })();

  const useAndroidRedirect = options.redirect === true;

  const razorpayConfig: Record<string, any> = isAndroid
    ? {
        key: options.key,
        amount: Math.round(Number(options.amount || 0)),
        currency: options.currency || 'INR',
        name: options.name || 'Ashirwad Enterprises',
        description: options.description || 'Official Commercial Wholesale Order Payment',
        image: options.image || 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        order_id: options.order_id,
        ...(useAndroidRedirect ? { callback_url: resolvedCallbackUrl, redirect: true } : { redirect: false }),
        prefill: {
          name: options.prefill?.name || '',
          email: options.prefill?.email || '',
          ...(sanitizedAndroidContact ? { contact: sanitizedAndroidContact } : {}),
        },
        notes: options.notes || {
          distributor: 'Ashirwad Enterprises',
          network: 'Authorized Commercial Network',
        },
        theme: {
          color: primaryColor,
          backdrop_color: options.theme?.backdrop_color || 'rgba(0,0,0,0.6)',
          hide_topbar: false,
        },
        retry: { enabled: false },
        ...(options.config || androidHiddenMethods ? { config: options.config || androidHiddenMethods } : {}),
      }
    : {
        key: options.key,
        amount: options.amount,
        currency: options.currency || 'INR',
        name: options.name || 'Ashirwad Enterprises',
        description: options.description || 'Official Commercial Wholesale Order Payment',
        image: options.image || 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        order_id: options.order_id,
        callback_url: resolvedCallbackUrl,
        redirect: options.redirect !== false,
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
        ...(options.config ? { config: options.config } : {}),
      };

  const emitSuccessOnce = (data: RazorpayPaymentSuccessData) => {
    if (hasSettledRef.current) return;
    if (!data.razorpay_payment_id) return;
    hasSettledRef.current = true;
    onSuccess({
      razorpay_payment_id: data.razorpay_payment_id,
      razorpay_order_id: data.razorpay_order_id || options.order_id || '',
      razorpay_signature: data.razorpay_signature || '',
    });
  };

  const emitErrorOnce = (error: RazorpayPaymentErrorData) => {
    if (hasSettledRef.current) return;
    hasSettledRef.current = true;
    onError(error);
  };

  const emitDismissOnce = () => {
    if (hasSettledRef.current) return;
    hasSettledRef.current = true;
    onDismiss();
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
    var _origOpen = window.open;
    var _isAndroid = ${isAndroid ? 'true' : 'false'};
    window.open = function(url) {
      if (url && typeof url === 'string') {
        if (_isAndroid && !/^https?:/i.test(url) && !/^about:/i.test(url)) {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'EXTERNAL_URL', url: url }));
          }
          return null;
        }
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
        }, 900);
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
      if (payload.event === 'SUCCESS') {
        // Supports both inline handler (`payload.data`) and /api/payments/razorpay-callback (`paymentId`, `orderId`, `signature`)
        const paymentId = payload.data?.razorpay_payment_id || payload.paymentId || payload.razorpay_payment_id;
        const orderId = payload.data?.razorpay_order_id || payload.orderId || payload.razorpay_order_id || options.order_id;
        const signature = payload.data?.razorpay_signature || payload.signature || payload.razorpay_signature || '';
        if (paymentId) {
          emitSuccessOnce({
            razorpay_payment_id: paymentId,
            razorpay_order_id: orderId,
            razorpay_signature: signature,
          });
        }
      } else if (payload.event === 'EXTERNAL_URL' && payload.url) {
        if (isAndroid) {
          openExternalAndroidPaymentUrl(String(payload.url)).catch(() => {});
        }
      } else if (payload.event === 'DISMISSED') {
        emitDismissOnce();
      } else if (payload.event === 'FAILED') {
        emitErrorOnce(payload.error || { description: 'Payment failed' });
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
          onPress: emitDismissOnce,
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      statusBarTranslucent={isAndroid ? false : undefined}
      onRequestClose={handleConfirmClose}
      onDismiss={emitDismissOnce}
    >
      <SafeAreaView
        style={[
          styles.safeContainer,
          isAndroid && {
            paddingTop: androidInsets.top,
            paddingBottom: androidInsets.bottom,
          },
        ]}
      >
        {/* Top bar with explicit Cancel control in case bank 3DS stalls */}
        <View style={styles.topBar}>
          <View style={styles.topBarLeft}>
            <Text style={styles.lockIcon}>🔒</Text>
            <Text style={styles.topBarTitle}>Razorpay Secure Checkout</Text>
          </View>
          <TouchableOpacity
            onPress={handleConfirmClose}
            activeOpacity={0.75}
            style={styles.cancelBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>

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
              setSupportMultipleWindows: isAndroid ? true : false,
              thirdPartyCookiesEnabled: true,
              sharedCookiesEnabled: true,
              ...(isAndroid
                ? {
                    mixedContentMode: 'always',
                    nestedScrollEnabled: true,
                    cacheEnabled: true,
                    keyboardDisplayRequiresUserAction: false,
                    onOpenWindow: (syntheticEvent: any) => {
                      const targetUrl = String(syntheticEvent?.nativeEvent?.targetUrl || '');
                      if (!targetUrl) return;
                      if (isNonHttpExternalScheme(targetUrl)) {
                        openExternalAndroidPaymentUrl(targetUrl).catch(() => {});
                      } else if (webViewRef.current?.injectJavaScript) {
                        webViewRef.current.injectJavaScript(
                          `window.location.href = ${JSON.stringify(targetUrl)}; true;`
                        );
                      }
                    },
                    onNavigationStateChange: (navState: any) => {
                      const navUrl = String(navState?.url || '');
                      const extracted = extractRazorpayParamsFromUrl(navUrl, options.order_id);
                      if (extracted) {
                        emitSuccessOnce(extracted);
                      }
                    },
                    onRenderProcessGone: () => {
                      if (!hasSettledRef.current) {
                        emitErrorOnce({ description: 'Payment view restarted unexpectedly. Please retry your payment.' });
                      }
                    },
                  }
                : {}),
              allowsInlineMediaPlayback: true,
              allowsBackForwardNavigationGestures: false,
              mediaPlaybackRequiresUserAction: false,
              userAgent:
                Platform.OS === 'ios'
                  ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
                  : 'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
              onMessage: handleMessage,
              onError: (syntheticEvent: any) => {
                const desc = syntheticEvent?.nativeEvent?.description;
                if (desc && !hasSettledRef.current) {
                  emitErrorOnce({ description: `Payment page error: ${desc}` });
                }
              },
              onShouldStartLoadWithRequest: (request: any) => {
                const url = String(request?.url || '');
                const lower = url.toLowerCase();

                // 1. External UPI & banking app intents
                if (isAndroid ? isNonHttpExternalScheme(url) : isExternalUpiScheme(url)) {
                  if (isAndroid) {
                    openExternalAndroidPaymentUrl(url).catch(() => {});
                  } else {
                    const openableUrl = normalizeExternalUpiUrl(url);
                    Linking.openURL(openableUrl).catch(() => {
                      Alert.alert(
                        'UPI App Not Found',
                        'Could not open this UPI app on your device. Please enter your UPI ID directly or choose Card / Netbanking.'
                      );
                    });
                  }
                  return false;
                }

                // 2. Direct parameter extraction if a redirect includes Razorpay payment fields in URL
                if (lower.includes('razorpay_payment_id') && lower.includes('razorpay_signature')) {
                  const matchPayment = url.match(/[?&#]razorpay_payment_id=([^&#]+)/);
                  const matchOrder = url.match(/[?&#]razorpay_order_id=([^&#]+)/);
                  const matchSig = url.match(/[?&#]razorpay_signature=([^&#]+)/);
                  if (matchPayment) {
                    emitSuccessOnce({
                      razorpay_payment_id: decodeURIComponent(matchPayment[1]),
                      razorpay_order_id: matchOrder ? decodeURIComponent(matchOrder[1]) : (options.order_id || ''),
                      razorpay_signature: matchSig ? decodeURIComponent(matchSig[1]) : '',
                    });
                    return false;
                  }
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lockIcon: {
    fontSize: 13,
  },
  topBarTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  cancelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#fee2e2',
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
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
