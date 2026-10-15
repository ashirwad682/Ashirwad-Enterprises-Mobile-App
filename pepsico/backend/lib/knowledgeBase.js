/**
 * Enterprise Knowledge Base for Ashirwad Enterprises
 * Comprehensive structured knowledge covering:
 * 1. Company Profile & Central Distribution Hub
 * 2. Website Navigation & Page Architecture
 * 3. Complete Settings Page Knowledge Base (All 16 Sections across 6 Groups)
 * 4. B2B Wholesale Policies (T&C, Shipping, Return/Refund, Privacy, Wallet)
 * 5. Wholesale FAQs & Operations
 */

export const COMPANY_PROFILE = {
  name: 'Ashirwad Enterprises',
  legalName: 'Ashirwad Enterprises Central Distribution Pvt. Ltd.',
  tagline: 'Leading Authorized Central Distributor & FMCG Wholesaler',
  headquarters: 'Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India',
  experience: '20+ years of trusted FMCG distribution excellence in Bihar',
  helplinePhone: '+91 9431024300',
  secondaryPhone: '+91 6203984567',
  supportEmail: 'ashirwadenterprisesbihar@gmail.com',
  workingHours: 'Monday to Saturday: 8:00 AM – 8:00 PM (Sunday Closed for inventory reconciliation)',
  serviceWindow: '24/7 Dedicated Support Ticketing & Online Order Booking',
  deliveryCoverage: 'Patna, Gaya, Muzaffarpur, Bhagalpur, Darbhanga, Begusarai, Purnia, Chapra, Arrah, and all authorized distributor routes across Bihar',
  keyBrands: [
    'Pepsi', 'Mountain Dew', '7UP', 'Mirinda', 'Sting Energy', 'Aquafina',
    'Slice', "Lay's", 'Kurkure', 'Doritos', 'Cheetos', 'Uncle Chipps',
    'Gatorade', 'Tropicana', 'Quaker'
  ],
  operationalModel: 'Strictly B2B Wholesale Platform for verified retail store owners, wholesale buyers, hotels, restaurants, caterers, and commercial institutions.'
};

export const WEBSITE_PAGES = [
  {
    id: 'overview',
    title: 'Overview & Dashboard Home',
    path: '/dashboard/home',
    description: 'Central operational dashboard showing live procurement stats, pending deliveries, volume slab highlights, and quick reorder shortcuts.',
    category: 'Dashboard',
    keywords: ['home', 'dashboard', 'overview', 'main page', 'start', 'reorder']
  },
  {
    id: 'products',
    title: 'Live Wholesale Products Catalog',
    path: '/dashboard/products',
    description: 'Complete live catalog of all 33+ authentic beverages, snacks, chips, and energy drinks with real-time stock levels, MRPs, wholesale pricing, and volume slabs.',
    category: 'Catalog',
    keywords: ['products', 'catalog', 'items', 'drinks', 'chips', 'beverages', 'snacks', 'pepsi', 'dew', 'lays', 'kurkure', 'sting']
  },
  {
    id: 'checkout',
    title: 'Cart & 1-Click Checkout',
    path: '/dashboard/checkout',
    description: 'Wholesale order review, address selection, coupon application, shipping method choice (Standard vs Priority Express), and instant payment via Wallet, COD, or UPI.',
    category: 'Ordering',
    keywords: ['cart', 'checkout', 'buy', 'place order', 'payment', 'shipping address']
  },
  {
    id: 'orders',
    title: 'Orders & GST Tax Invoices',
    path: '/dashboard/orders',
    description: 'Complete procurement history, order status tracking (Pending, Approved, Dispatched, Delivered, Cancelled), and instant downloadable digitally-signed GST Tax Invoices in PDF format.',
    category: 'Orders',
    keywords: ['orders', 'my orders', 'order history', 'invoice', 'bill', 'receipt', 'tax invoice', 'gst bill', 'download invoice']
  },
  {
    id: 'track',
    title: 'Live Delivery Journey Tracking',
    path: '/dashboard/track',
    description: 'Real-time vehicle GPS tracking, assigned driver name, contact phone number, commercial vehicle number, and 4-digit doorstep OTP verification handshake.',
    category: 'Logistics',
    keywords: ['track', 'tracking', 'live tracking', 'driver', 'delivery partner', 'vehicle', 'gps', 'where is my order']
  },
  {
    id: 'analytics',
    title: 'Analytics & Spend Insights',
    path: '/dashboard/analytics',
    description: 'Monthly and annual procurement charts, category-wise spending breakdown, volume slab savings tracker, and procurement export tools.',
    category: 'Analytics',
    keywords: ['analytics', 'spend', 'spending', 'report', 'charts', 'monthly purchase', 'savings']
  },
  {
    id: 'notifications',
    title: 'Notifications & Dispatch Alerts',
    path: '/dashboard/notifications',
    description: 'Real-time system alerts including order approvals, driver dispatch notifications, wallet credits, restock alerts, and exclusive volume discount offers.',
    category: 'Communication',
    keywords: ['notifications', 'alerts', 'messages', 'updates', 'order alerts']
  },
  {
    id: 'wallet',
    title: 'Wholesale Wallet & Ledger',
    path: '/dashboard/wallet',
    description: 'Pre-funded wholesale procurement balance for instant 1-click checkout and 0-second refund credits from cancelled orders. (Note: Wallet balance cannot be used for VIP membership upgrades).',
    category: 'Finance',
    keywords: ['wallet', 'balance', 'topup', 'recharge', 'ledger', 'cashback', 'refunds']
  },
  {
    id: 'profile',
    title: 'User Profile & Business Details',
    path: '/dashboard/profile',
    description: 'Business KYC verification status, registered trade name, Account UID, contact credentials, member since date, and VIP Partner standing.',
    category: 'Account',
    keywords: ['profile', 'account', 'business details', 'kyc', 'uid', 'membership status']
  },
  {
    id: 'settings',
    title: 'Settings Hub',
    path: '/dashboard/settings',
    description: 'Comprehensive 16-section account configuration center covering profile, addresses, KYC documents, security, active sessions, privacy, notifications, email, WhatsApp, payments, wallet, app preferences, connected accounts, developer API, support, and account management.',
    category: 'Settings',
    keywords: ['settings', 'preferences', 'configure', 'change password', 'sessions', 'api key', 'dark mode']
  },
  {
    id: 'support_ticket',
    title: 'Raise Support Ticket',
    path: '/support/ticket',
    description: 'Submit formal support queries, report damaged crates/leakages, request order cancellations, or dispute shortages with photo attachment support.',
    category: 'Support',
    keywords: ['support', 'ticket', 'complaint', 'raise ticket', 'damage', 'cancellation request', 'helpdesk']
  },
  {
    id: 'chat_assistance',
    title: 'Live Chat Assistance',
    path: '/support/chat',
    description: 'Real-time agent and duty manager messaging portal for urgent order inquiries, billing disputes, and route coordination.',
    category: 'Support',
    keywords: ['chat', 'assistance', 'live chat', 'talk to agent', 'manager chat', 'customer care']
  },
  {
    id: 'premium',
    title: 'B2B VIP Partner Portal',
    path: '/dashboard/premium',
    description: 'Official VIP Partner pass management (₹999/yr), 15 free express shipments per year, 24-hr advance product access, scannable QR certificate pass, and tax invoices.',
    category: 'Membership',
    keywords: ['premium', 'vip', 'membership', 'upgrade', 'qr code', 'free express', 'privileges']
  },
  {
    id: 'verify_membership',
    title: 'Verify VIP Membership Pass',
    path: '/verify/membership',
    description: 'Public verification portal for scanning and validating genuine distributor VIP accreditation certificates and invoices.',
    category: 'Verification',
    keywords: ['verify', 'certificate', 'scannable qr', 'verify membership', 'accreditation']
  },
  {
    id: 'terms',
    title: 'Terms & Conditions',
    path: '/terms-conditions',
    description: 'Official wholesale business terms, minimum order quantities (MOQs), KYC compliance rules, and GST invoicing terms.',
    category: 'Legal',
    keywords: ['terms', 'conditions', 't&c', 'rules', 'legal', 'moq']
  },
  {
    id: 'shipping_policy',
    title: 'Shipping & Delivery Policy',
    path: '/shipping-policy',
    description: 'Delivery timelines (24-48h standard, same-day Priority Express before 12 PM), Bihar coverage districts, and doorstep OTP verification rules.',
    category: 'Legal',
    keywords: ['shipping policy', 'delivery policy', 'timings', 'express delivery fee', 'otp delivery']
  },
  {
    id: 'refund_policy',
    title: 'Return, Refund & Cancellation Policy',
    path: '/return-refund-policy',
    description: '24-hour damage reporting window with photo proof, instant cancellation for pending orders, 0-second wallet refunds, and 24-48h UPI/bank refunds.',
    category: 'Legal',
    keywords: ['refund policy', 'return policy', 'cancellation policy', 'damaged goods', 'how to return']
  },
  {
    id: 'privacy_policy',
    title: 'Privacy & Data Security Policy',
    path: '/privacy-policy',
    description: 'Commercial data confidentiality, 256-bit encryption for GST & settlement records, and zero third-party data sharing guarantee.',
    category: 'Legal',
    keywords: ['privacy policy', 'data security', 'encryption', 'confidentiality']
  }
];

/**
 * COMPLETE SETTINGS PAGE KNOWLEDGE BASE (ALL 16 SECTIONS ACROSS 6 GROUPS)
 * Exactly mirrors Settings.jsx configuration and capabilities.
 */
export const SETTINGS_SECTIONS = [
  // GROUP 1: ACCOUNT
  {
    id: 'profile',
    group: 'ACCOUNT',
    label: 'Profile & Business',
    icon: '👤',
    tabHash: 'profile',
    url: '/dashboard/settings#profile',
    searchKeywords: 'profile name email avatar phone member id bio role business organization gstin pan change name update phone store name',
    summary: 'Manage personal contact credentials, business identity, GSTIN, PAN, and commercial entity type.',
    features: [
      'Personal Profile: Full Name, Display Name, Registered Email, Mobile Phone (+91), Short Bio, Profile Photo/Avatar.',
      'Business Entity: Business/Store Name, 15-digit GSTIN, Permanent Account Number (PAN), Business Type (Wholesale Distributor, Retail Store, Restaurant/Hotel, Institution, Supermarket), Organization Size.',
      'Account Metrics: Unique Account UID (e.g. PEP-USR-XXXXXXXX), Member Since date, Verification Badge, VIP Partner status.'
    ],
    stepByStepInstructions: [
      '1. Navigate to **Settings** from the sidebar menu or open [/dashboard/settings#profile](/dashboard/settings#profile).',
      '2. Under the **ACCOUNT** group in the left menu, select **Profile & Business**.',
      '3. To update personal info: Edit your Full Name, Display Name, Contact Phone, or Bio in the input fields.',
      '4. To update business details: Enter your registered Business Name, 15-digit GSTIN, PAN, and select your Business Entity Type.',
      '5. Click the **Save Changes** button at the bottom of the section. A confirmation toast will notify you that changes were saved successfully.'
    ]
  },
  {
    id: 'addresses',
    group: 'ACCOUNT',
    label: 'Addresses & Locations',
    icon: '📍',
    tabHash: 'addresses',
    url: '/dashboard/settings#addresses',
    searchKeywords: 'addresses warehouse location shipping delivery address pincode add address change address edit address delete address default address godown shop',
    summary: 'Manage primary and secondary wholesale delivery warehouses, retail shops, and godown locations across Bihar.',
    features: [
      'Saved Locations: View all registered commercial delivery addresses with location type tags (Warehouse, Shop, Godown, Office).',
      'Add New Address: Contact Person Name, Phone Number, Street Address, Landmark, 6-digit Pincode (with automatic city & state lookup), City, State, and Location Type.',
      'Default Address: Set any address as the primary delivery destination for 1-click rapid checkout.',
      'Edit & Delete: Modify details or remove obsolete delivery locations.'
    ],
    stepByStepInstructions: [
      '1. Open **Settings** and click on **Addresses & Locations** or visit [/dashboard/settings#addresses](/dashboard/settings#addresses).',
      '2. To add a new location: Click the **+ Add New Address** button at the top right of the section.',
      '3. Fill in the Contact Name, Mobile Number, Street Address, Landmark, and enter your 6-digit Pincode (the city and state will populate automatically).',
      '4. Choose the location type tag (**Warehouse**, **Shop**, **Godown**, or **Office**).',
      '5. Check **Set as Default Address** if you want this location pre-selected at checkout.',
      '6. Click **Save Address**. To edit or delete an existing address, click the **Edit** (✏️) or **Delete** (🗑️) icons on that address card.'
    ]
  },
  {
    id: 'documents',
    group: 'ACCOUNT',
    label: 'Documents & KYC',
    icon: '📄',
    tabHash: 'documents',
    url: '/dashboard/settings#documents',
    searchKeywords: 'documents kyc aadhaar pan gst certificate verification identity trade license fssai upload document verify business approve document status',
    summary: 'Upload and monitor required business compliance documents for wholesale tier pricing and verified dispatch privileges.',
    features: [
      'Required Documents: Aadhaar Card, PAN Card, GST Registration Certificate, Trade License / FSSAI / Shop Act License.',
      'Status Indicators: Approved 🟢 (Verified), Under Review 🟡 (Pending distribution manager check), or Pending Upload 🔴.',
      'File Upload Guidelines: Supports PDF, PNG, JPG files up to 10MB per document.',
      'Audit Trail: View upload timestamp, file size, document type, and rejection remarks if any.'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** and select **Documents & KYC** or open [/dashboard/settings#documents](/dashboard/settings#documents).',
      '2. Review the four official compliance slots: **Aadhaar Card**, **PAN Card**, **GST Certificate**, and **Trade License**.',
      '3. On the document you wish to submit, click **Upload File** (or **Replace File** if re-submitting).',
      '4. Select your file from your computer or phone (PDF, JPG, or PNG under 10MB).',
      '5. Click **Submit for Verification**.',
      '6. Our Patna Central Hub compliance team verifies submitted documents within 24 business hours. The status tag will automatically turn to 🟢 **Approved**.'
    ]
  },

  // GROUP 2: SECURITY
  {
    id: 'security',
    group: 'SECURITY',
    label: 'Security & Login',
    icon: '🔄',
    tabHash: 'security',
    url: '/dashboard/settings#security',
    searchKeywords: 'security password 2fa two factor passkeys login auth score change password update password reset password biometric security strength',
    summary: 'Protect account credentials with password updates, 2FA multi-factor authentication, and security strength analysis.',
    features: [
      'Change Password: Securely update password by entering Current Password, New Password, and Confirm Password.',
      'Password Strength Meter: Real-time evaluation of password complexity (minimum 8 characters, uppercase, lowercase, numbers, special characters).',
      'Two-Factor Authentication (2FA / MFA): Enable extra security requiring an Email OTP or Authenticator code during login.',
      'Security Score & Audit: Live account security score (0-100%) and timestamp of last password modification.'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** and click **Security & Login** or visit [/dashboard/settings#security](/dashboard/settings#security).',
      '2. Under the **Change Password** card, enter your **Current Password**.',
      '3. Enter your **New Password** ensuring it contains at least 8 characters with a mix of uppercase letters, numbers, and special symbols.',
      '4. Retype the password in **Confirm New Password**.',
      '5. Click **Update Password**. You will see a success confirmation toast.',
      '6. To turn on Two-Factor Authentication: Scroll to **Two-Factor Authentication (2FA)**, toggle the switch to **Enabled**, and complete the OTP verification.'
    ]
  },
  {
    id: 'sessions',
    group: 'SECURITY',
    label: 'Active Sessions',
    icon: '🔒',
    tabHash: 'sessions',
    url: '/dashboard/settings#sessions',
    searchKeywords: 'active sessions devices macbook iphone windows logout signout browser terminate session revoke device remote logout who is logged in',
    summary: 'Inspect all currently logged-in devices and terminate suspicious or unused browser sessions remotely.',
    features: [
      'Device Telemetry: Detects device name (MacBook, Windows PC, iPhone, Android), browser (Chrome, Safari, Edge, Firefox), operating system, and screen resolution.',
      'Session Details: IP address, approximate geographical location (City, State), and last active timestamp.',
      'Current Device Badge: Clearly marks the device you are currently operating.',
      'Revoke Session: Terminate an individual session on another device with 1 click.',
      'Revoke All Other Sessions: Instantly sign out of all devices and browsers except your current window.'
    ],
    stepByStepInstructions: [
      '1. Open **Settings** and select **Active Sessions** or navigate to [/dashboard/settings#sessions](/dashboard/settings#sessions).',
      '2. Review the list of active sessions displaying device model, browser, IP address, and last activity time.',
      '3. To log out from an individual device: Click the red **Revoke** / **Sign Out** button next to that specific device.',
      '4. To log out from all devices at once: Click the **Revoke All Other Sessions** button located at the top right of the section.',
      '5. That device will immediately be logged out and forced back to the login screen on its next request.'
    ]
  },
  {
    id: 'privacy',
    group: 'SECURITY',
    label: 'Privacy & Data',
    icon: '🛡️',
    tabHash: 'privacy',
    url: '/dashboard/settings#privacy',
    searchKeywords: 'privacy data download export consent sharing delete my data export archive json csv telemetry analytics compliance',
    summary: 'Export comprehensive account archives, customize telemetry consents, and manage data retention rights.',
    features: [
      'Download Data Archive: Instant one-click export of complete account history (Profile, Orders, Wallet Ledger, Saved Addresses, Settings) in structured JSON or CSV format.',
      'Consent Toggles: Enable or disable anonymous performance telemetry, feature usage analytics, and commercial marketing profiling.',
      'Data Privacy Standards: 256-bit encryption for commercial records, DPDPA / GDPR compliance, and strict zero-third-party-sharing guarantee.'
    ],
    stepByStepInstructions: [
      '1. Navigate to **Settings** > **Privacy & Data** or visit [/dashboard/settings#privacy](/dashboard/settings#privacy).',
      '2. Under **Download Your Data Archive**, select your preferred format (**JSON** or **CSV**).',
      '3. Click **Export Archive**. Your browser will immediately download a complete archive of your profile, orders, wallet transactions, and addresses.',
      '4. Under **Consent & Data Sharing**, toggle **Usage Telemetry** or **Personalized Offers** according to your preference.',
      '5. Click **Save Privacy Preferences**.'
    ]
  },

  // GROUP 3: COMMUNICATION
  {
    id: 'notifications',
    group: 'COMMUNICATION',
    label: 'Notifications',
    icon: '🔔',
    tabHash: 'notifications',
    url: '/dashboard/settings#notifications',
    searchKeywords: 'notifications push email sms whatsapp order alerts offers notification channels disable notifications enable alerts',
    summary: 'Customize communication channels across Push, Email, SMS, and WhatsApp for critical wholesale order milestones.',
    features: [
      'Notification Channels: Browser Web Push Notifications, Transactional Email, SMS Text, and WhatsApp Gateway.',
      'Alert Categories: Order Status Updates (Approved, Dispatched, Delivered), Payment & Refund Receipts, Volume Slab Deals & Offers, Security & Password Alerts.',
      'Granular Matrix: Independent on/off toggles for each channel within each alert category.'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** > **Notifications** or visit [/dashboard/settings#notifications](/dashboard/settings#notifications).',
      '2. View the notification channels table with columns for **Push**, **Email**, **SMS**, and **WhatsApp**.',
      '3. For each category (e.g. **Order Updates**, **Payments & Refunds**, **Wholesale Deals**, **Security Alerts**), check or uncheck the respective boxes.',
      '4. Click **Save Notification Preferences**. Your preferences are applied immediately.'
    ]
  },
  {
    id: 'email',
    group: 'COMMUNICATION',
    label: 'Email Preferences',
    icon: '✉️',
    tabHash: 'email',
    url: '/dashboard/settings#email',
    searchKeywords: 'email preferences unsubscribe marketing invoices receipts order emails promotional newsletter weekly digest stop emails',
    summary: 'Manage transactional billing notices and one-click unsubscribe from promotional marketing emails.',
    features: [
      'Transactional Emails: Order Placement Confirmation, Digitally Signed GST Invoices, Payment Settlement Confirmations, Security & OTP Alerts.',
      'Commercial Digests: Weekly Wholesale Procurement Summary, Slab Discount Alerts, Seasonal Stock Arrival Bulletins.',
      'Promotional Newsletters: One-click global toggle to unsubscribe from all marketing communications without affecting critical tax invoices.'
    ],
    stepByStepInstructions: [
      '1. Open **Settings** and click **Email Preferences** or navigate to [/dashboard/settings#email](/dashboard/settings#email).',
      '2. Verify your registered email address shown at the top.',
      '3. Toggle specific email types on or off (e.g., Invoices, Order Confirmations, Payment Confirmations).',
      '4. To unsubscribe from all marketing emails: Turn off the **Promotional & Marketing Newsletters** toggle.',
      '5. Click **Save Email Preferences**.'
    ]
  },
  {
    id: 'sms_whatsapp',
    group: 'COMMUNICATION',
    label: 'SMS & WhatsApp',
    icon: '📱',
    tabHash: 'sms_whatsapp',
    url: '/dashboard/settings#sms_whatsapp',
    searchKeywords: 'sms whatsapp mobile phone number otp communication whatsapp gateway driver arrival dispatch alerts phone binding',
    summary: 'Configure official WhatsApp Business Gateway alerts and SMS notifications for live order fulfillment.',
    features: [
      'WhatsApp Business Gateway: Real-time WhatsApp messages for order confirmation, dispatch tracking links, driver arrival alert with mobile number, and doorstep delivery OTP.',
      'SMS Notifications: Standard SMS delivery alerts for low-bandwidth environments.',
      'Mobile Number Verification: Link and verify secondary mobile numbers for warehouse dispatch alerts.'
    ],
    stepByStepInstructions: [
      '1. Navigate to **Settings** > **SMS & WhatsApp** or open [/dashboard/settings#sms_whatsapp](/dashboard/settings#sms_whatsapp).',
      '2. Verify your primary mobile number (+91).',
      '3. Under **WhatsApp Gateway**, switch the toggle to **Active** to receive instant dispatch updates, driver contact numbers, and delivery OTPs via WhatsApp.',
      '4. Toggle **SMS Backup Alerts** if you want fallback SMS notifications.',
      '5. Click **Save Communication Channels**.'
    ]
  },

  // GROUP 4: FINANCE
  {
    id: 'payments',
    group: 'FINANCE',
    label: 'Payments & Billing',
    icon: '💳',
    tabHash: 'payments',
    url: '/dashboard/settings#payments',
    searchKeywords: 'payments billing upi card razorpay bank method invoice default payment gst billing auto pay net banking',
    summary: 'Configure default checkout payment methods, saved UPI addresses, Razorpay credentials, and tax invoice billing profiles.',
    features: [
      'Default Payment Preference: Choose preferred payment method for faster checkout: Wholesale Wallet, UPI / QR, Cash on Delivery (COD), or RTGS / Net Banking.',
      'Saved Payment Methods: Secure tokenized UPI VPA handles (e.g. business@okhdfcbank) and saved cards.',
      'GSTIN Billing Details: Default GST registration number and billing address applied automatically to all generated tax invoices.'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** and select **Payments & Billing** or visit [/dashboard/settings#payments](/dashboard/settings#payments).',
      '2. Under **Default Payment Preference**, select your preferred payment mode (**Wholesale Wallet**, **UPI**, **COD**, or **Net Banking**).',
      '3. Under **Saved Payment Methods**, view or add your primary UPI ID or business card.',
      '4. Under **Tax Invoicing Profile**, ensure your registered GSTIN and legal billing name are correct.',
      '5. Click **Save Billing Preferences**.'
    ]
  },
  {
    id: 'wallet',
    group: 'FINANCE',
    label: 'Wallet & Ledger',
    icon: '🪙',
    tabHash: 'wallet',
    url: '/dashboard/settings#wallet',
    searchKeywords: 'wallet ledger balance credits debits transactions statement topup add money recharge payment refund',
    summary: 'Manage wholesale wallet balance, instant top-ups, transaction ledger history, and statement exports.',
    features: [
      'Live Balance Display: Real-time available wholesale procurement balance.',
      'Wallet Top-Up: 1-click recharge options (₹1,000, ₹5,000, ₹10,000, or custom amount) via UPI, Debit/Credit Card, or Net Banking.',
      'Transaction Ledger: Filterable ledger showing Credits (+), Debits (-), Refunds (+), and Volume Rebates with order IDs and timestamps.',
      'Statement Download: Export PDF or CSV ledger statements for internal business accounting.',
      'Important Rule: The Wholesale Wallet balance is strictly used for purchasing wholesale inventory crates during checkout. It CANNOT be used for VIP Partner membership upgrades.'
    ],
    stepByStepInstructions: [
      '1. Navigate to **Settings** > **Wallet & Ledger** or open [/dashboard/settings#wallet](/dashboard/settings#wallet) (you can also use the dedicated [/dashboard/wallet](/dashboard/wallet) page).',
      '2. To top up your wallet: Select a preset amount (₹1,000, ₹5,000, ₹10,000) or enter a custom amount in the top-up box.',
      '3. Click **Top-up Wallet**. The secure Razorpay checkout modal will open.',
      '4. Complete the payment using your preferred UPI app (PhonePe, Google Pay, Paytm), Card, or Net Banking. Funds are credited instantly (0 seconds).',
      '5. To download your account ledger: Click **Download Statement** at the top right of the transaction table.'
    ]
  },

  // GROUP 5: APPLICATION
  {
    id: 'app_prefs',
    group: 'APPLICATION',
    label: 'App Preferences',
    icon: '⚙️',
    tabHash: 'app_prefs',
    url: '/dashboard/settings#app_prefs',
    searchKeywords: 'app preferences dark mode theme light language english hindi layout density appearance change theme switch dark mode',
    summary: 'Customize application theme, language localization, and layout display density.',
    features: [
      'Appearance Theme: Light Mode ☀️ (clean corporate white/orange), Dark Mode 🌙 (modern sleek dark gray/black), or System Default 🖥️.',
      'Language Localization: English (default) or Hindi (हिंदी) with full dashboard translations.',
      'Layout Density: Comfortable (spacious cards) vs Compact (dense tabular data for high-frequency inventory management).'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** > **App Preferences** or visit [/dashboard/settings#app_prefs](/dashboard/settings#app_prefs).',
      '2. Under **Theme & Appearance**, click **Light Mode** or **Dark Mode**. The application appearance updates instantly without a page refresh.',
      '3. Under **Language**, select **English** or **Hindi (हिंदी)** to change the platform interface language.',
      '4. Under **Display Density**, toggle between **Comfortable** and **Compact**.',
      '5. Click **Save App Preferences**.'
    ]
  },
  {
    id: 'connected_accounts',
    group: 'APPLICATION',
    label: 'Connected Accounts',
    icon: '🔗',
    tabHash: 'connected_accounts',
    url: '/dashboard/settings#connected_accounts',
    searchKeywords: 'connected accounts google microsoft apple integrations sso link account unlink login with google social login',
    summary: 'Link or disconnect Single Sign-On (SSO) providers for convenient 1-click passwordless login.',
    features: [
      'Supported SSO Providers: Google Account, Microsoft Account, Apple ID.',
      'Account Linking: Connect external social login to your existing Ashirwad Enterprises wholesale account.',
      'Account Unlinking: Disconnect any external provider while preserving standard email and password authentication.'
    ],
    stepByStepInstructions: [
      '1. Navigate to **Settings** > **Connected Accounts** or visit [/dashboard/settings#connected_accounts](/dashboard/settings#connected_accounts).',
      '2. View the status of **Google**, **Microsoft**, and **Apple** accounts.',
      '3. To connect an account: Click **Connect** next to your provider (e.g. Google) and authenticate in the popup window.',
      '4. To disconnect: Click the **Unlink** button next to the connected provider.',
      '5. Note: You must always have either a verified password or at least one connected provider to prevent account lockout.'
    ]
  },
  {
    id: 'api_developer',
    group: 'APPLICATION',
    label: 'API & Developer Access',
    icon: '🔑',
    tabHash: 'api_developer',
    url: '/dashboard/settings#api_developer',
    searchKeywords: 'api developer keys token webhooks docs scopes secret erp integration developer access generate api key create webhook',
    summary: 'Generate secure API access tokens and configure webhook listeners for ERP, POS, and inventory integration.',
    features: [
      'API Keys: Generate scoped API keys for automated bulk ordering and ERP inventory syncing.',
      'Permission Scopes: products:read, orders:create, orders:read, payments:read, reports:read.',
      'Secret Token Management: View key prefix, creation date, and revoke compromised keys immediately.',
      'Webhooks: Add HTTP callback endpoints with shared secret for real-time notifications on events (order.created, order.dispatched, order.delivered, payment.success).'
    ],
    stepByStepInstructions: [
      '1. Open **Settings** and select **API & Developer Access** or visit [/dashboard/settings#api_developer](/dashboard/settings#api_developer).',
      '2. To generate a new token: Click the **+ Generate New API Key** button.',
      '3. Enter a descriptive key name (e.g. "Store POS System") and select the required permission scopes.',
      '4. Click **Create Key**. Copy your secret API token immediately and store it securely (it will not be shown again).',
      '5. To set up a Webhook: Scroll to **Webhooks**, click **Add Webhook**, enter your server URL and select the subscription events.'
    ]
  },
  {
    id: 'support',
    group: 'APPLICATION',
    label: 'Support & System',
    icon: '🛠️',
    tabHash: 'support',
    url: '/dashboard/settings#support',
    searchKeywords: 'support system help diagnostics ticket version uptime status connectivity test report issue platform health',
    summary: 'Perform system connectivity diagnostics, verify platform uptime, and access direct helpdesk channels.',
    features: [
      'System Diagnostics: Real-time database latency, API server status (Operational 🟢), and network latency test.',
      'App Version & Build: Current build release and changelog information.',
      'Direct Support Portals: Quick navigation shortcuts to [Raise Support Ticket](/support/ticket) and [Chat Assistance](/support/chat).'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** > **Support & System** or open [Settings Support](/dashboard/settings#support).',
      '2. Inspect the **System Health** card showing API and database connectivity status.',
      '3. To run a network check: Click **Run Diagnostics Test** to verify latency between your browser and our central Patna distribution server.',
      '4. If you have an issue with an order or account: Click **Open Support Ticket** to navigate directly to the ticket submission portal, or click **Live Helpdesk Chat** to chat with our operations team.'
    ]
  },

  // GROUP 6: DANGER ZONE
  {
    id: 'danger_zone',
    group: 'DANGER ZONE',
    label: 'Account Management',
    icon: '⚠️',
    tabHash: 'danger_zone',
    url: '/dashboard/settings#danger_zone',
    searchKeywords: 'delete account deactivate danger zone close account terminate account pause account account management',
    summary: 'Temporarily deactivate ordering privileges or request permanent, irreversible account deletion.',
    features: [
      'Temporary Deactivation: Put account on hold to prevent accidental orders or unauthorized staff logins while preserving order history and wallet balance.',
      'Permanent Deletion: Complete, irreversible account deletion purging personal profile, saved addresses, and active credentials.',
      'Security Safeguards: Requires entering your current password and confirming an email OTP to prevent accidental deletion.'
    ],
    stepByStepInstructions: [
      '1. Go to **Settings** and select **Account Management (Danger Zone)** or visit [/dashboard/settings#danger_zone](/dashboard/settings#danger_zone).',
      '2. **To Deactivate Temporarily:** Click **Deactivate Account**, enter your password, and click **Confirm Deactivation**. Your account will be paused and can be reactivated anytime by logging back in.',
      '3. **To Permanently Delete:** Click **Request Account Deletion**.',
      '4. Review the warning notification (you will forfeit active wallet balance, VIP Partner privileges, and past order records).',
      '5. Enter your current password and click **Permanently Delete Account**.'
    ]
  }
];

/**
 * B2B WHOLESALE POLICIES KNOWLEDGE BASE
 */
export const POLICIES = {
  terms: {
    title: 'Terms & Conditions (T&C)',
    url: '/terms-conditions',
    highlights: [
      'B2B Wholesale Exclusivity: Strictly for verified wholesale buyers, supermarkets, hotels, restaurants, institutions, and businesses across Bihar.',
      'KYC Compliance: Wholesale pricing requires uploading genuine business proof (Aadhaar, PAN, GST Certificate, or Trade License).',
      'Minimum Order Quantities (MOQ): Minimum 1 Case/Crate for Beverages (12–24 units) and 1 Carton for Snacks/Chips (30–60 packets).',
      'GST Invoices: Every completed order receives a digitally signed GST Tax Invoice with complete HSN codes and CGST/SGST breakdown downloadable in PDF from Orders dashboard.'
    ]
  },
  shipping: {
    title: 'Shipping & Delivery Policy',
    url: '/shipping-policy',
    highlights: [
      'Coverage: Patna, Gaya, Muzaffarpur, Bhagalpur, Darbhanga, Begusarai, Purnia, Chapra, Arrah, and all authorized distributor routes across Bihar.',
      'Standard Delivery: Dispatched within 24 to 48 hours from Patna Central Distribution Hub.',
      'Priority Express Delivery: Same-day warehouse dispatch for orders placed before 12:00 PM. Standard fee is ₹500 (Free for VIP Partners).',
      'OTP Delivery Handshake: High-value wholesale shipments require a 4-digit verification OTP at doorstep before stock handover.',
      'Live Driver Tracking: Real-time driver name, phone number, vehicle type, and journey coordinates available in Track Orders.'
    ]
  },
  refund: {
    title: 'Return, Refund & Cancellation Policy',
    url: '/return-refund-policy',
    highlights: [
      'Damaged / Broken Bottles / Leakages: Must be reported within 24 hours of doorstep delivery via the Raise Support Ticket portal with clear photos.',
      'Shortage & Wrong Items: Verified against delivery manifest and compensated immediately with replacement or refund.',
      'Order Cancellation: Orders in "Pending" or "Processing" status can be cancelled instantly with 100% full refund. Orders assigned to a delivery partner or dispatched cannot be auto-cancelled.',
      'Refund Timelines: Wholesale Wallet refunds are instant (0 seconds credit). UPI and Bank transfer refunds are processed in 24–48 banking business hours.'
    ]
  },
  wallet: {
    title: 'Wholesale Wallet Policy',
    url: '/dashboard/wallet',
    highlights: [
      'Product Procurement Only: The dedicated Wholesale Wallet balance is strictly reserved for purchasing wholesale inventory crates during checkout.',
      'CANNOT Be Used for VIP Upgrades: Wallet balance CANNOT be used to pay for VIP Partner membership upgrades (which require direct online Razorpay payment).',
      '1-Click Rapid Checkout: Instant wholesale order processing with zero payment gateway latency.',
      'Auto Refund Hub: All cancelled orders, volume reconciliations, and return approvals are instantly credited to the wallet balance with zero transaction fees.'
    ]
  },
  vip: {
    title: 'B2B VIP Partner Membership',
    url: '/dashboard/premium',
    highlights: [
      'Annual Fee: ₹999 / Year (Strictly non-refundable, payable via Direct Online Payment: UPI / NetBanking / Cards).',
      '15 Free Express Shipments per year (5 credited automatically every 4 months, saving ₹7,500 annually in logistics fees).',
      '24-Hour Early Access to high-demand inventory allocations, seasonal flavors, and warehouse clearance slots.',
      'VIP Priority Warehouse Dispatch with expedited picking at Patna Central Hub and minimum cancellation rates.',
      'Official Scannable Digital VIP Pass & Accreditation Certificate with instant GST tax invoices.'
    ]
  }
};

/**
 * COMPREHENSIVE WHOLESALE FAQs
 */
export const FAQS = [
  {
    q: 'How do I place an order?',
    a: 'Browse products in the [Products Catalog](/dashboard/products), add required cartons or cases to your cart, and proceed to [Checkout](/dashboard/checkout) to choose payment method (Wallet, UPI, COD) and delivery address.',
    category: 'Ordering'
  },
  {
    q: 'What is the minimum order quantity (MOQ)?',
    a: 'For beverages (Pepsi, Sting, Dew, 7UP), MOQ is 1 case (12 to 24 units). For snacks and chips (Lays, Kurkure, Doritos), MOQ is 1 carton (30 to 60 packets).',
    category: 'Ordering'
  },
  {
    q: 'How do volume slab discounts work?',
    a: 'Volume slab discounts automatically reduce carton prices when you order in bulk quantities. Slabs are applied dynamically during cart calculation and checkout.',
    category: 'Pricing'
  },
  {
    q: 'How do I track my delivery and contact the driver?',
    a: 'Go to [Track Order](/dashboard/track) or ask me for your latest order status. Once an order is dispatched, you can view the assigned driver name, phone number (+91), vehicle number, and live tracking map.',
    category: 'Logistics'
  },
  {
    q: 'Can I cancel my order?',
    a: 'Yes, orders in "Pending" or "Processing" status can be cancelled immediately from your Orders tab with a 100% full refund. If an order is already "Dispatched" or assigned to a fleet driver, automated cancellation is locked to prevent transit loss; you must raise a support ticket.',
    category: 'Cancellation'
  },
  {
    q: 'Where do refunds go and how long do they take?',
    a: 'Refunds credited to your Wholesale Wallet happen instantly (0 seconds). Refunds requested to original bank/UPI payment methods take 24 to 48 banking business hours.',
    category: 'Refunds'
  },
  {
    q: 'Can I use my Wholesale Wallet balance to buy VIP membership?',
    a: 'No. The Wholesale Wallet balance is strictly restricted for purchasing wholesale inventory products during checkout. VIP membership upgrades must be paid via Direct Online Payment (UPI, Cards, NetBanking).',
    category: 'Wallet'
  },
  {
    q: 'How do I upload my GST or Aadhaar for KYC verification?',
    a: 'Navigate to [Documents & KYC](/dashboard/settings#documents). Choose the document card (Aadhaar, PAN, GST, or Trade License), click Upload File (PDF/JPG under 10MB), and submit for review. Documents are approved within 24 hours.',
    category: 'Settings'
  },
  {
    q: 'How do I change my account password?',
    a: 'Navigate to [Security & Login](/dashboard/settings#security). Enter your current password, type your new strong password (at least 8 characters with letters, numbers, and symbols), confirm it, and click Update Password.',
    category: 'Settings'
  },
  {
    q: 'How do I log out of other devices or check active sessions?',
    a: 'Go to [Active Sessions](/dashboard/settings#sessions). Review all logged-in devices and click "Revoke" next to any device or click "Revoke All Other Sessions" to sign out everywhere else.',
    category: 'Settings'
  },
  {
    q: 'How do I switch to Dark Mode or change language to Hindi?',
    a: 'Go to [App Preferences](/dashboard/settings#app_prefs). Select Dark Mode or Light Mode under Theme, or choose Hindi (हिंदी) under Language.',
    category: 'Settings'
  },
  {
    q: 'How do I add a new delivery warehouse address?',
    a: 'Go to [Addresses & Locations](/dashboard/settings#addresses). Click "+ Add New Address", fill in contact details, street address, and pincode (city/state populate automatically), select location type, and click Save Address.',
    category: 'Settings'
  },
  {
    q: 'How can I download an official GST Tax Invoice?',
    a: 'In the Ashirwad mobile app, tap the [Orders](/dashboard/orders) tab at the bottom, find your order card, and tap the "📄 Invoice" button. This opens the official GST Tax Invoice with view, PDF download, print, and share options. Invoices include full HSN codes and CGST/SGST tax breakdowns for claiming Input Tax Credit (ITC).',
    category: 'Invoicing'
  },
  {
    q: 'How do I view invoice in the mobile app?',
    a: 'To view your invoice in the mobile app, tap the "Orders" tab in the bottom navigation bar. Locate the order you want the bill for, and tap the "📄 Invoice" button on the order card. You can also tap the "📄 Invoice" button on the order card directly in this chatbot.',
    category: 'Invoicing'
  },
  {
    q: 'How do I track my order and get delivery OTP in the mobile app?',
    a: 'In the mobile app, tap the "Orders" tab at the bottom and tap "🚚 Track Live" on your order card, or open the "Track Order" screen. You will see the live delivery route, assigned driver name with a 1-tap call button, and your 4-digit doorstep delivery OTP required at stock handover.',
    category: 'Logistics'
  },
  {
    q: 'How does the Wholesale Wallet work in the mobile app?',
    a: 'In the mobile app, tap the "Wallet" tab at the bottom. You can view your real-time pre-funded balance, top up instantly using Razorpay UPI or Net Banking, view your transaction ledger history, and download an official Account Statement PDF. Wallet funds provide instant 1-click checkout for crate purchases.',
    category: 'Wallet'
  },
  {
    q: 'How do volume slab discounts work in the mobile app?',
    a: 'In the mobile app, tap the "Products" tab to browse beverages and snacks. Each product displays active volume slab tiers (Tier 1: 5-9 units 5% OFF, Tier 2: 10-24 units 10% OFF, Tier 3: 25+ units 15% OFF). As you increase item quantities in your Cart, the volume discount is calculated and applied automatically in real time.',
    category: 'Pricing'
  },
  {
    q: 'How do I update KYC documents or add warehouse delivery address in mobile settings?',
    a: 'In the mobile app, tap "Settings" (or gear icon on Profile). Go to "Addresses & Locations" to add or edit delivery warehouses and godowns with automatic pincode lookup. Go to "Documents & KYC" to upload your GST Certificate, Aadhaar Card, PAN Card, or Trade License.',
    category: 'Settings'
  },
  {
    q: 'How do I raise a support ticket or report damaged bottles in the mobile app?',
    a: 'In the mobile app, open "Support Ticket" from the menu or tap the support button on an order card. Select your issue category (e.g. Broken Crate, Bottle Leakage, Shortage), attach photo proof directly from your camera, and submit. Our Patna warehouse manager will review and approve replacement or wallet refund.',
    category: 'Support'
  }
];
