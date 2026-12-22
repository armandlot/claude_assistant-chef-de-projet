# Connect your Google Calendar

PO Pocket reads your meetings for the day and writes the slots you book back into your calendar.
It talks to Google directly from your browser or phone. There is no PO Pocket server in between.

## For users: connect your account (1 minute)

Works the same in a browser tab and in the app installed on your phone's home screen.

1. Open **Today** and tap **Sync with my calendar** (or **Settings → Calendar → Connect Google
   Calendar**). Google's sign-in page opens.
2. Choose the Google account that holds your work calendar.
3. If Google says it **"hasn't verified this app"**, tap **Continue**. This is normal while the app is
   in test mode: only accounts listed as test users get this far.
4. Allow access to your calendar events. If Google shows a checkbox for it, **tick it**, otherwise the
   app cannot read anything.
5. You are back in PO Pocket. Your meetings and free slots appear under **Your day**. Tap **Book** on a
   task, then a free slot: the event is written to your calendar.

**Good to know**

- Access lasts **one hour** and is kept **only in memory**: no refresh token, nothing stored. When it
  expires, or after you reopen the app, tap **Sync with my calendar** again. Google remembers your
  choice, so it takes a second.
- **Disconnect** revokes access right away. You can also remove it any time at
  <https://myaccount.google.com/permissions>.
- Personal slots are written as `Busy · <code>`. The meaning of your codes never leaves the device.
- The app only asks for `calendar.events`: read your events and create or delete the ones it books. It
  cannot read your contacts, email or other Google data.

**If something goes wrong**

| Message                                  | What to do                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| "Google did not grant access…"           | You declined, or the account is not a test user. Ask the owner to add your Google account under **Audience → Test users**, then try again. |
| "Your calendar session has expired…"     | Normal after one hour. Tap **Sync with my calendar**.                                                                                      |
| "Could not reach Google…"                | Check your connection.                                                                                                                     |
| Google shows `redirect_uri_mismatch`     | The owner must add the app's exact address, **with** the trailing `/`, under **Authorized redirect URIs** (step 4 below).                  |
| No "Sync with my calendar" button at all | This deployment has no Google client ID yet. The app shows the owner's setup steps instead; see below.                                     |

## For the owner: set up a deployment (once, about 10 minutes)

Google requires every app that reads a calendar to declare an OAuth **client ID**. It is free and
public (not a secret). Without it, the app hides the Google option and keeps working.

1. **Project and API.** In [Google Cloud Console](https://console.cloud.google.com/), create a project
   (e.g. "PO Pocket"). In **APIs & Services → Library**, enable **Google Calendar API**.
2. **Consent screen.** In **Google Auth Platform**:
   - **Branding:** app name and your support email.
   - **Audience:** **External**, keep the app in **Testing**, and add every Google account that will
     connect under **Test users** (up to 100).
   - **Data access:** add the scope `https://www.googleapis.com/auth/calendar.events`.
3. **Client.** **Clients → Create client → Web application**.
4. **Addresses.** Use the app's address exactly as the browser shows it (e.g.
   `https://po-pocket.<account>.workers.dev`):
   - **Authorized JavaScript origins:** the address **without** a trailing slash, plus
     `http://localhost:5173` for development.
   - **Authorized redirect URIs:** the same addresses **with** a trailing slash,
     `https://po-pocket.<account>.workers.dev/` and `http://localhost:5173/`.

   Add a custom domain the same way if you use one. Changes can take a few minutes to apply.

5. **Client ID in the build.** Copy the client ID (it ends with `.apps.googleusercontent.com`).
   - **Cloudflare:** in your Worker, **Settings → Build → Variables and secrets**, add
     `VITE_GOOGLE_CLIENT_ID` as a **build** variable, then redeploy. It is baked in at build time.
   - **Local:** put `VITE_GOOGLE_CLIENT_ID=...` in `.env.local` (see `.env.example`).
6. **Check.** Open the deployed app, tap **Sync with my calendar** and follow the user steps above.

> `calendar.events` is a **sensitive** scope. In **Testing**, only listed test users can connect and
> Google shows the "unverified app" screen. Opening the app to anyone requires Google's verification
> (privacy policy, homepage, a demo video of the scope in use).

## How it works

Sign-in is Google's OAuth 2.0 flow for browser apps, by full-page redirect (decision 016 in
[decisions.md](decisions.md)):

1. The app sends you to `accounts.google.com` with `response_type=token`, the `calendar.events` scope,
   the app root as `redirect_uri` and a random `state`, which is kept in `sessionStorage` for the
   round trip.
2. Google sends you back to the app with the access token in the URL fragment (`#access_token=…`). A
   fragment is never sent to the hosting server.
3. At startup, before routing, the app checks `state`, keeps the token in memory and removes it from
   the address bar and history.
4. Calendar calls go straight to `www.googleapis.com` with that token. **Disconnect** calls Google's
   revoke endpoint.

Code: `src/calendar/google.ts`, tests in `src/calendar/google.test.ts`.
