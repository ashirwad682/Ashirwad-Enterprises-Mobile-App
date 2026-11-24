# Security Policy

Ashirwad Enterprises takes the security and integrity of our mobile applications, backend services, and customer data seriously. This document outlines our security policy, supported software versions, vulnerability disclosure process, and secure engineering practices across both **Android** and **iOS** platforms.

---

## 🛡️ Supported Versions

We provide active security patches and vulnerability mitigations for the following versions of the **Ashirwad Connect** mobile application:

| Version | Supported | Status | Notes |
| :--- | :---: | :--- | :--- |
| **`v2.8.x`** | ✅ Yes | **Active Production** | Current stable release with local dev auth isolation & timezone engine |
| **`v2.7.x`** | ⚠️ Yes | **Maintenance** | Critical security patches only |
| **`< v2.7.0`** | ❌ No | **End of Life (EOL)** | Please upgrade to the latest release immediately |

---

## 🚨 Reporting a Vulnerability

If you believe you have found a security vulnerability in Ashirwad Connect (Android / iOS / Backend APIs), please report it to us responsibly. **Do not create public GitHub issues or discussions for undisclosed security vulnerabilities.**

### Contact Channels
- **Primary Security Email**: [ashirwadenterprisesbihar@gmail.com](mailto:ashirwadenterprisesbihar@gmail.com)
- **Email Subject**: `[SECURITY VULNERABILITY] Ashirwad Connect - <Brief Title>`

### What to Include in Your Report
To help us triage and investigate efficiently, please include:
1. **Description**: A clear summary of the potential vulnerability and the attack scenario.
2. **Affected Components**: Specify whether the issue affects Android, iOS, Backend APIs, or specific modules (Auth, Payments, Geofencing, Order Management).
3. **Step-by-Step Reproduction**: Detailed steps or Proof of Concept (PoC) code/scripts demonstrating the vulnerability.
4. **Impact Assessment**: The potential impact (e.g., unauthorized data access, privilege escalation, spoofing, denial of service).
5. **Suggested Mitigation** (Optional): Any recommended remediation or patches.

### Response Timelines & SLA
- **Initial Acknowledgment**: Within **24 to 48 hours** of receiving your report.
- **Triage & Validation**: Within **3 business days**.
- **Remediation & Patching**:
  - **Critical (CVSS 9.0–10.0)**: Fix target within **7 calendar days**.
  - **High (CVSS 7.0–8.9)**: Fix target within **14 calendar days**.
  - **Medium/Low (CVSS < 7.0)**: Addressed in the next planned minor release cycle.
- **Public Disclosure**: Coordinated disclosure after verified patches have been deployed to production and distributed via app stores / GitHub releases.

---

## 🔒 Security Architecture & Practices

### 1. Role-Based Access Control (RBAC)
- Multi-tier role isolation across five operational roles: `Retailer / User`, `Admin`, `Manager`, `Delivery Partner`, and `Warehouse Operator`.
- Row-Level Security (RLS) policies enforced on Supabase/PostgreSQL backends to prevent cross-tenant data leakage.
- JWT-based authentication with cryptographically signed tokens and automated session expiration.

### 2. Local Dev Authentication Isolation
- `DEV_TEST_ACCOUNTS` credentials strictly operate in local sandbox environments.
- Dev credentials automatically bypass cloud egress to eliminate quota leaks and isolate local testing from production databases.

### 3. Data Protection & Encryption
- **In-Transit**: Mandatory HTTPS / TLS 1.3 encryption across all network boundaries and API interactions.
- **At-Rest**: Sensitive user tokens and cryptographic secrets are stored using platform-native hardware keystores (Android Keystore System & iOS Keychain Services).
- **No Plaintext Logging**: Authentication credentials, OTPs, and customer personal identifiable information (PII) are scrubbed from production console outputs and crash logs.

### 4. Geofencing & Anti-Tampering
- Delivery validation enforces device-level hardware GPS coordinates with mock-location tamper detection to prevent spoofed delivery confirmations.
- Biometric authentication (Face ID / Touch ID / BiometricPrompt) optionally gated for high-privilege management actions.

---

## 🤝 Responsible Disclosure & Safe Harbor

Ashirwad Enterprises supports responsible security research conducted in good faith. If you comply with this policy during your investigation:
- We will not pursue legal action against you.
- We will work cooperatively with you to understand and resolve the reported issue.
- With your permission, we will publicly credit your contribution in our Release Notes and Security Hall of Fame.

Thank you for helping keep Ashirwad Enterprises and our community safe!
