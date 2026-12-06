# Extension Connect

Extension Connect is a Chrome extension for finding people by username and sharing official Chrome Web Store links.

## Version 3.0.0

This version connects to the Supabase project configured in `popup.js` and includes:
- Anonymous device sign-in (no email or password in the extension).
- Username profile creation and username search.
- Sending official Chrome Web Store links to another username.
- Viewing incoming pending links and accepting or declining them.
- Session storage and refresh-token handling in Chrome local storage.

## Important account limitation

Anonymous profiles are tied to the browser/device that created them. If browser data is cleared or the extension is moved to another device, the profile may not be recoverable. Account linking/recovery should be added before a public launch.

## Install for local testing

1. Download the repository ZIP from GitHub and extract it.
2. Open `chrome://extensions` in Chrome.
3. Turn on Developer mode if your browser allows it.
4. Select **Load unpacked** and choose the folder containing `manifest.json`.

If Chrome is managed by a school or organization, its administrator may restrict extension installation. This project does not bypass those restrictions.

## Security notes

- The Supabase publishable key in the client is designed for public client applications. It is not a secret.
- Row Level Security must remain enabled on both database tables. Never put a Supabase secret or service-role key in this extension.
- The extension validates that shared URLs use the official Chrome Web Store hostnames.
- The extension shares links only; it does not send extension files or install extensions.
- This project is a prototype and needs testing, abuse protection, account recovery, and privacy review before public release.
