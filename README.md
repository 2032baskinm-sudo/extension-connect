# Extension Connect

Extension Connect lets people find one another by username and share official Chrome Web Store links.

## Version 4.0.0 — two-person approval

- Anonymous device sign-in and username profiles.
- Search for other Extension Connect users.
- Send official Chrome Web Store links as requests.
- The sender must approve a request before it appears in the recipient's inbox.
- The recipient can accept or decline an approved request.
- Accepting opens the official Chrome Web Store listing; Chrome still requires the receiver to choose whether to install.
- The popup checks for new approved incoming requests while it remains open and displays an in-app notice.

## Important limitations

- This is not a silent or automatic installer. Chrome requires the receiver's normal installation approval.
- It does not bypass school or organization policies.
- Notifications are currently shown inside the extension popup; there are no operating-system notifications while the popup is closed.
- Anonymous profiles are tied to the browser/device. Account recovery or device transfer is not implemented.
- The app is a prototype and needs broader testing, abuse prevention, privacy review, and account recovery before public release.

## Install for local testing

1. Download the repository ZIP and extract it.
2. Open `chrome://extensions` in Chrome.
3. Turn on Developer mode if your browser allows it.
4. Select **Load unpacked** and choose the extracted folder containing `manifest.json`.

If Chrome is managed by a school or organization, its administrator may restrict extension installation. This project does not bypass those restrictions.

## Supabase security

- The client uses a Supabase publishable key, which is intended for public client applications.
- Keep Row Level Security enabled on both public tables.
- Never put a Supabase secret or service-role key in this extension.
- The database uses sender and receiver ownership policies; senders can approve only their own requests, and recipients can respond only to sender-approved requests.
- Only official Chrome Web Store HTTPS hostnames are accepted.
