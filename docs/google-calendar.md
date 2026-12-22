# Connect your Google Calendar

PO Pocket reads your meetings for the day and writes the slots you book back into your calendar.
Each user connects **their own** Google account through **their own private link**. Nobody else is
involved: no app owner to ask, no Google Cloud project, no invitation list, no server of ours, no
setting to fill in on the hosting.

## How it works in one paragraph

You install a small script (about 60 lines, shown in full in the app) in **your** Google account,
with Google Apps Script. Google runs it for you, under your own authorization, and gives it a private
web address. The app generates a random secret key, which is written into your copy of the script, and
keeps the address and key on your device. Only an app holding that key can use your link. You can
read the script, change it, or delete it at any time.

## Set it up (about 3 minutes, once)

Easier on a computer: connect there, then connect your phone with one paste (see below).

1. In PO Pocket, tap **Sync with my calendar** (Today) or **Connect my Google Calendar** (Settings).
2. **Copy the script.** Tap **Copy the script**. It already contains your secret key.
3. **Paste it in Apps Script.** Tap **Open Google Apps Script** (or go to
   <https://script.google.com/create>), signed in with the Google account that holds your calendar.
   Delete the sample code, paste yours, then save (disk icon).
4. **Deploy it.**
   1. **Deploy → New deployment**, then the gear icon → **Web app**.
   2. **Execute as: Me.** **Who has access: Anyone.** Then **Deploy**.
   3. **Authorize access** and choose your account. Google warns that it "hasn't verified this app":
      choose **Advanced → Go to (your project) → Allow**. This is your own script; Google never
      verifies scripts that people write for themselves.
5. **Paste the address.** Copy the **Web app URL** (it ends with `/exec`), paste it in the app, then
   tap **Connect**. Your meetings and free slots appear under **Your day**.

From then on the app reconnects by itself each time you open it. There is no hourly sign-in.

### Your phone (or any other device)

On the device that is already connected: **Settings → Calendar → Copy the code for another device**.
Send it to yourself, then paste it at step 5 on the other device. The code is the address plus the
key: keep it private, like a password.

## Why "Who has access: Anyone"?

The app calls your script directly from the browser, without your Google cookies. "Anyone" means
Google does not ask for a Google sign-in on each call. **What protects your calendar is the secret
key**: the script answers nothing without it. Anyone who has neither the address nor the key can do
nothing; together, they are what grants access, so keep them private.

## What the script can do

- Read the events of the requested day from your **default calendar** (title, start, end, whether you
  declined).
- Create events, which it tags as PO Pocket events.
- Delete **only** the events it tagged. It refuses to delete anything else.

Personal slots are written as `Busy · <code>`. The meaning of your codes never leaves the device.

Google shows the script's permission as "See, edit, share, and permanently delete all the calendars
you can access". This is how Apps Script names calendar access. The code above is what actually
runs, and it only does what this list says.

## Revoke or reset

- **In the app:** **Disconnect** forgets the address on this device. **Start over with a new key**
  makes a new key; then copy the new script and redeploy it.
- **In Google:** open the project in Apps Script and **Deploy → Manage deployments → Archive**, or
  delete the project. You can also remove its access at <https://myaccount.google.com/permissions>.
- **The link and the key are never in exports.** Import a backup and the device keeps its own link.

## If something goes wrong

| Message in the app                               | What to do                                                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "This is not an Apps Script web app address"     | Copy the **Web app URL** from the deployment dialog. It starts with `https://script.google.com/` and ends with `/exec` (not `/dev`).                         |
| "Your link answered with a Google page…"         | In **Manage deployments**, check **Execute as: Me** and **Who has access: Anyone**, and that you went through **Authorize access**.                          |
| "This link belongs to a script with another key" | The script in Apps Script is older than your key. Copy the script again, paste it, save, then **Manage deployments → Edit → Version: New version → Deploy**. |
| "Could not reach Google"                         | Check your connection.                                                                                                                                       |
| Work account (Google Workspace) refuses "Anyone" | Your organization blocks public web apps. Use a personal Google account, or ask your admin.                                                                  |

## Technical notes

- Calls are `POST` requests with a `text/plain` JSON body: a "simple" request, so there is no CORS
  preflight and no cookie is sent. Apps Script answers through a redirect to
  `script.googleusercontent.com`, which allows any origin.
- Code: `src/calendar/appsScript.ts` (script generator, provider) and its tests. Decision 017 in
  [decisions.md](decisions.md).
- **Self-hosters only:** the app still supports Google's OAuth sign-in when the deployment is built with
  `VITE_GOOGLE_CLIENT_ID`. It shows as a secondary "Sign in with Google (this deployment)" option.
  That path needs a Google Cloud project, a consent screen and test users, so it is not the default.
