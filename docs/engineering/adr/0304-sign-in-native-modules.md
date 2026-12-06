# ADR 0304: Sign-in native pieces: local SMS Retriever module, expo-screen-capture, expo-application

- **Status:** Accepted (owner chose the local module, 2026-12-06)
- **Workstream:** WS3

**Decision:** Android OTP autofill uses Google Play services' SMS Retriever (master plan §6: 11-character app hash, no SMS permission) through a **local Expo module**, `apps/mobile/modules/sms-retriever` (about 100 lines of Kotlin on `play-services-auth-api-phone` 18.2.0), instead of a third-party library; iOS uses `textContentType="oneTimeCode"` with the domain-bound SMS line and `webcredentials:paisaroll.com`. **`expo-screen-capture`** sets `FLAG_SECURE` on the OTP and consent screens (Plan §8). **`expo-application`** reads the Play Install Referrer to pre-fill the referral code. Both are Expo modules not named in §6. The app calls the network only through `platformFetch` (URL + plain init), because the global fetch is Expo's WinterCG implementation, which rejects `Request` objects created elsewhere.
