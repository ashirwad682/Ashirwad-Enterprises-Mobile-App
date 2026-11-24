# Contributing to Ashirwad Connect

Thank you for your interest in contributing to the **Ashirwad Connect** mobile ecosystem. To maintain code quality, security, and consistent architecture across all five operational applications, please follow the guidelines below.

---

## 🏛️ Monorepo Structure

- `ashirwad-enterprises-mobile/apps/user/`: Retailer B2B client application.
- `ashirwad-enterprises-mobile/apps/admin/`: Executive management and audits dashboard.
- `ashirwad-enterprises-mobile/apps/manager/`: Territory orders and manager interface.
- `ashirwad-enterprises-mobile/apps/delivery/`: Delivery partner routing and proof-of-delivery.
- `ashirwad-enterprises-mobile/apps/warehouse/`: Inventory receiving, bin tracking, and dispatch.
- `ashirwad-enterprises-mobile/packages/auth/`: Cross-app authentication logic and test credentials.
- `ashirwad-enterprises-mobile/packages/utils/`: Timezone calculations, number formatters, and slab models.

---

## 🌿 Branching & Git Workflow

1. **Branch Naming**:
   - `feat/<short-description>`: New features or major enhancements.
   - `fix/<short-description>`: Bug fixes or error resolutions.
   - `docs/<short-description>`: Documentation, guides, or preview assets.
2. **Commit Messages**:
   - Use imperative, conventional commit format (e.g., `feat:`, `fix:`, `docs:`, `refactor:`).
3. **Pull Requests**:
   - Submit PRs targeting the `main` branch.
   - Fill out the provided PR template completely.

---

## 🧪 Testing & Verification

Before submitting changes, ensure:
1. **Timezone Safety**: Dates must use resilient mathematical IST (UTC+5:30) fallbacks via `festivalEngine.ts`.
2. **Local Dev Auth Isolation**: Do not hardcode cloud tokens or bypass production RLS policies outside designated local dev mocks.
3. **Simulator / Device Tests**: Verify rendering on both iOS and Android viewports.

---

## 🔒 Security

For security vulnerability disclosures, please refer to our [Security Policy](SECURITY.md). Do not submit public issues for security vulnerabilities.
