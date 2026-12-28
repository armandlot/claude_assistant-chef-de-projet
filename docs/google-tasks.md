# Sync with Google Tasks

Optional, off by default. Your open tasks and a list named **PO Pocket** in Google Tasks stay in
step, both ways. It uses the same private link as [your calendar](google-calendar.md): a script in
your own Google account. There is no server of ours.

## Set it up (once)

Connect your calendar first. Then, in PO Pocket: **Settings → Task source → Google Tasks**. The app
shows these steps:

1. **Update your script.** Copy the new script, open your existing project in
   [Apps Script](https://script.google.com/home), replace all the code, save.
2. **Add the service.** Left column: **Services + → Google Tasks API → Add**. Keep the name `Tasks`.
3. **Give permission.** Select the `authorize` function, tap **Run**, allow access. The log says
   "Google Tasks OK".
4. **Publish.** **Deploy → Manage deployments → pencil → Version: New version → Deploy.** The address
   does not change.
5. **Turn it on.** Back in PO Pocket, tap **Check and turn on**.

On another device, connect the calendar with the code from the first one, then go straight to step 5.

## What is synced

| Synced both ways                          | Stays on the device                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| Title, description, due date, done or not | Type and duration, important, urgent, feeling, top 3, start date, bookings |

- A task that comes from Google gets the Standard type and no priority, and is due today if it has no
  date there. Nothing is written back to Google for that missing date.
- Tasks already finished before the first sync are not sent or imported.
- It syncs when the app opens or comes back, just after a change, and when the network returns.
  **Nothing syncs while the app is closed.** Offline changes wait on the device.

## When both sides changed

- Different fields: both changes are kept.
- The same field: the latest edit wins.
- Edited on one side, deleted on the other: the edit wins and the task stays.
- Deleted in Google: the task is deleted here too, unless it is finished (kept as history).
- The whole list deleted or renamed in Google: nothing is deleted here. A new list is made and your
  open tasks are sent again.

Turning the sync off, or deleting all your data in the app, deletes nothing in Google.

## Technical notes

- Merge rules: `src/domain/taskSync.ts` (pure, unit-tested). Client:
  `src/connectors/tasks/googleTasks.ts`. Triggers: `src/ui/state/taskSync.svelte.ts`. Decision 023
  in [decisions.md](decisions.md).
- The tests run the real generated script against an in-memory Google account.
