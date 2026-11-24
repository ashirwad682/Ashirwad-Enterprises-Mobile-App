<p align="center">
  <img src="docs/images/ashirwad_logo.png" alt="Ashirwad Enterprises Logo" width="160" style="border-radius: 24px;" />
</p>

<h1 align="center">Ashirwad Connect</h1>

<p align="center">
  <strong>Enterprise B2B Distribution & Supply Chain Mobile Suite</strong><br>
  Built for high-volume FMCG operations, tiered retail order management, real-time logistics, and multi-role enterprise workflows.
</p>

<p align="center">
  <a href="https://github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App/releases/tag/v2.8.0">
    <img src="https://img.shields.io/badge/Release-v2.8.0-blue.svg?style=for-the-badge&logo=github" alt="Release v2.8.0" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Android%20%7C%20iOS-green.svg?style=for-the-badge&logo=android&logoColor=white" alt="Platforms" />
  <img src="https://img.shields.io/badge/Framework-React%20Native%20%7C%20Expo-61DAFB.svg?style=for-the-badge&logo=react" alt="React Native Expo" />
  <a href="SECURITY.md">
    <img src="https://img.shields.io/badge/Security-Policy%20Enforced-red.svg?style=for-the-badge&logo=shield" alt="Security Policy" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-AEPL-orange.svg?style=for-the-badge" alt="License" />
  </a>
</p>

---

## 📸 App Interface & Previews

<div align="center">
  <table>
    <tr>
      <th width="50%" align="center"><b>Retailer Login & Live Status</b></th>
      <th width="50%" align="center"><b>Local Dev Auth Credentials Matrix</b></th>
    </tr>
    <tr>
      <td align="center">
        <img src="docs/images/app_login_preview.png" alt="Ashirwad Connect Login Screen on iPhone 18 Pro" width="340" />
      </td>
      <td align="center">
        <img src="docs/images/app_dev_auth_preview.png" alt="Local Dev Auth Matrix with 5 Roles" width="340" />
      </td>
    </tr>
    <tr>
      <td align="center"><em>Brand welcome interface, floating Dev Auth trigger, and secure OTP verification.</em></td>
      <td align="center"><em>Instant one-tap credential autofill for all 5 roles with cloud bypass.</em></td>
    </tr>
  </table>
</div>

---

## 🚀 Key Features in v2.8.0

- **🧪 Local Dev Auth Credentials Matrix**:
  - Built-in modal providing instant single-tap credential autofill across all 5 user tiers (`Retailer`, `Admin`, `Manager`, `Delivery Partner`, `Warehouse Operator`).
  - Automatically isolates development testing from production Supabase cloud quotas and location-gating checks.
- **🕒 Resilient Timezone Engine (`Asia/Kolkata` / UTC+5:30)**:
  - Pure mathematical calendar fallback algorithm eliminating `RangeError: Incorrect timeZone information provided` crashes across diverse Android & iOS runtimes.
- **🎬 Festive Video & Audio Branding**:
  - Dynamic festive welcome engine with local video asset bundling (Guru Nanak Jayanti, Chhath Puja, Diwali) and graceful offline fallback.
- **📦 Tiered Slab Pricing & Volume Rebates**:
  - Real-time client-side calculation for bulk brand wholesale discounts, promotional coupons, and customized retailer margin structures.
- **🚚 Live Delivery & Fleet Dispatch**:
  - Driver task assignment, route milestones, and GPS anti-tamper verification.

---

## 🏛️ Monorepo Architecture

Ashirwad Connect is architected as a modular monorepo containing specialized client applications and shared packages:

```
Ashirwad-Enterprises-Mobile-App/
├── ashirwad-enterprises-mobile/
│   ├── apps/
│   │   ├── user/         # Retailer B2B Ordering & Account Portal (v2.8.0)
│   │   ├── admin/        # Executive Administration, Audits & Analytics
│   │   ├── manager/      # Territory Order Processing & Manager Portal
│   │   ├── delivery/     # Driver Task Dispatch & Proof-of-Delivery
│   │   └── warehouse/    # Inventory Intake, Bin Management & Packing
│   └── packages/
│       ├── auth/         # Shared Role Authentication & Dev Credential Matrix
│       ├── utils/        # Timezone Fallbacks, Date Math & Price Slabs
│       └── ui/           # Reusable Design System & Glassmorphic Components
├── docs/
│   └── images/           # High-resolution screenshots and branding assets
├── LICENSE               # License terms and conditions
├── SECURITY.md           # Security disclosure policy and SLA
└── README.md             # Project documentation
```

---

## 📥 Downloads & Installation

Pre-compiled production binaries for **v2.8.0** are published on our GitHub Releases page:

| Platform | Package | Format | Direct Download |
| :--- | :--- | :---: | :--- |
| **Android** | Ashirwad Connect User | `.apk` | [Download Android APK](https://github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App/releases/download/v2.8.0/Ashirwad_Connect_User_v2.8.0.apk) |
| **iOS** | Ashirwad Connect User | `.ipa` | [Download iOS IPA](https://github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App/releases/download/v2.8.0/Ashirwad_Connect_User_v2.8.0.ipa) |
| **iOS Simulator** | Ashirwad Connect Bundle | `.zip` | [Download Simulator Bundle](https://github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App/releases/download/v2.8.0/Ashirwad_Connect_User_v2.8.0_AppBundle.zip) |

---

## 🛠️ Developer Setup & Local Execution

### Prerequisites
- **Node.js**: `v18.0.0` or higher
- **JDK**: OpenJDK 17 (`JAVA_HOME` pointing to JDK 17)
- **Xcode**: 16+ (for iOS simulator or device builds)
- **Android Studio**: Android SDK Build-Tools 34+

### 1. Install Dependencies
```bash
git clone https://github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App.git
cd Ashirwad-Enterprises-Mobile-App/ashirwad-enterprises-mobile
npm install
```

### 2. Start Local Development Bundler
```bash
cd apps/user
npx expo start
```

### 3. Run on Emulators / Simulators
- **iOS (iPhone 18 Pro / 16 / 15)**:
  ```bash
  npx expo run:ios
  ```
- **Android (Emulator or connected USB device)**:
  ```bash
  npx expo run:android
  ```

---

## 🔐 Security & Vulnerability Reporting

Security and user trust are central to Ashirwad Enterprises. If you detect any potential vulnerability, please review our [Security Policy (SECURITY.md)](SECURITY.md) and report it directly to:

- 📧 **Security Contact**: [ashirwad682@gmail.com](mailto:ashirwad682@gmail.com)

---

## 📜 License

This repository is governed by the [Ashirwad Enterprises Public License](LICENSE).  
Copyright (c) 2026 Ashirwad Enterprises. All rights reserved.
