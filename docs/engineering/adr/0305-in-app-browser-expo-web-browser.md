# ADR 0305: In-app browser for legal documents: expo-web-browser

- **Status:** Accepted
- **Workstream:** WS3

**Decision:** The consent screen opens the Terms of Use and the Privacy Policy with **`expo-web-browser`** (`~58.1.0`, published 2026-11-17, an Expo module installed with `npx expo install`). It shows the page in the system's in-app browser (SFSafariViewController on iOS, Chrome Custom Tabs on Android), not a WebView we control, so the user stays in the app without the app being able to read or change the page. PRD §5.4 asks for documents to open in an in-app browser.
