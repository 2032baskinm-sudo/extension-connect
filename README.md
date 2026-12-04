# Extension Connect

Extension Connect is a Chrome extension project for sharing official Chrome Web Store links using usernames.

## Current prototype (v2.0.0)

This first username-only prototype can:
- Save a username locally on the current browser.
- Save official Chrome Web Store extension links locally.
- Open saved links and remove them.

## Not connected yet

This prototype does **not** yet:
- Create accounts or verify that usernames are unique.
- Search for other users.
- Deliver links to another person's device.
- Accept or decline remote link requests.
- Discover nearby devices over Wi-Fi.

Those features require a secure online backend and additional development. A username saved in this prototype is local to the current browser; it is not a public account.

## Install for local testing

1. Download the repository ZIP from GitHub.
2. Extract the ZIP.
3. Open `chrome://extensions` in Chrome.
4. Turn on Developer mode if your browser allows it.
5. Select **Load unpacked** and choose the folder containing `manifest.json`.

If Chrome is managed by a school or organization, its administrator may restrict extension installation. This project does not bypass those restrictions.

## Privacy and safety

- The prototype stores the username and saved links using Chrome's local extension storage.
- It does not request email addresses or passwords.
- It shares links only; it does not send extension files or install extensions.
- Installing items from the Chrome Web Store requires an internet connection and remains subject to Chrome and device policies.
