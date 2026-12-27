# Improvement ideas

A parking lot, written on 2026-12-27. **Nothing here is decided or scheduled.** We come back to it
once the app has been used for real, and pick from it based on usage and user feedback. When an idea
is built, remove it from here and record the choice in [decisions.md](decisions.md).

**Effort** is a rough guess: S (small), M (medium), L (large).

## The goal: beat procrastination

The purpose of PO Pocket is to help people beat procrastination. An audit of the app on 2026-12-23
came to one conclusion: **it helps you plan, but nothing helps you start.**

### What the research suggests

| Finding                                                                                              | Strength of the evidence                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Procrastination is largely a way to escape the discomfort a task causes, more than bad planning.     | Theoretical review: [Sirois and Pychyl, 2013](https://eprints.whiterose.ac.uk/91793)                                                                                                           |
| Forgiving yourself for procrastinating goes with less of it next time.                               | One student sample: [summary of Wohl et al., 2010](https://www.psychologytoday.com/us/blog/dont-delay/200903/self-forgiveness-reduces-procrastination)                                         |
| A very small first step makes starting easier.                                                       | Promising but thin: [2025 study](https://www.universityofcalifornia.edu/index%2Ephp/news/two-minute-fix-procrastination)                                                                       |
| Deciding when and where to act helps people reach their goals.                                       | Strong for goals in general: [meta-analysis of 94 studies](https://cancercontrol.cancer.gov/brp/constructs/implementation_intentions/goal_intent_attain.pdf). Mixed for procrastination itself |
| Tracking progress helps, more so when it is written down.                                            | Good, small to medium effect: [meta-analysis of 138 studies](https://eprints.whiterose.ac.uk/87431)                                                                                            |
| Urgent tasks win over important ones, less so when people are reminded of the payoff as they choose. | Five experiments: [summary of Zhu et al., 2018](https://hub.jhu.edu/2018/05/31/meeting-deadlines-time-management-behaviors)                                                                    |

These were read as abstracts and summaries, not full papers. Check the source before quoting one
publicly.

### What gets in the way today

1. There is no "Start" action: a task can only be booked, edited or ticked.
2. Booked slots are silent: the app turns off the calendar reminder on the events it creates.
3. In the demo, the first task sits more than a full phone screen down, below the AI card and the
   timeline.
4. A ticked task disappears from Today, with no trace of what was achieved.
5. A task only fits a slot as long as its full duration, so a 90-minute task often finds none.
6. The due date defaults to today, which creates false urgency, then "Overdue" the next day.

### Batch 1: help people start

| Idea                      | What it does                                                                                                                                       | Fixes | Effort |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ |
| **"Now" card**            | One single task at the top of Today, with a "Just 5 minutes" button. At the end: continue or stop, with no blame either way.                       | 1, 3  | M      |
| **First step field**      | An optional tiny first action on each task ("open the doc and write the title"). The AI review can suggest one.                                    | 1     | M      |
| **Reminder at slot time** | Turn the calendar reminder on for booked slots, with the first step in the event. Users of the Apps Script link must copy and redeploy the script. | 2     | S      |

### Batch 2: move forward without guilt

| Idea                               | What it does                                                                               | Fixes | Effort |
| ---------------------------------- | ------------------------------------------------------------------------------------------ | ----- | ------ |
| **"Done today"**                   | A section on Today listing finished tasks, and tasks that were only started.               | 4     | S      |
| **"Replan?" instead of "Overdue"** | Neutral wording, with one tap to pick a new day or slot.                                   | 6     | S      |
| **Book part of a big task**        | Offer a 25-minute slot when the full duration does not fit.                                | 5     | S      |
| **Optional due date**              | Stop defaulting to today; allow no due date. Changes the task model and the export format. | 6     | M      |

### Batch 3: understand what blocks

| Idea                        | What it does                                                                                                                                                                                | Effort |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **"What is blocking you?"** | After several postponements, one question: too vague, too big, unpleasant, or not useful? Each answer leads to an action: clarify, split, do 5 minutes, or drop it. Needs a postpone count. | M      |
| **Remind the stakes**       | An optional "why it matters" line, shown when choosing what to do, so that important work is not beaten by urgent work.                                                                     | S      |

### What to avoid

- Streaks to protect, scores and insistent notifications: they risk bringing the guilt back.
- Features that make organising longer. Sorting tasks can itself become a way to procrastinate, so
  the app should stay quick to leave.

## Google Calendar connection

Today each user connects through their own Apps Script link (decision 017). It respects every current
constraint, but takes about 3 minutes and several steps. If users give up there, the options are:

| Option                                    | Gain                                       | Cost                                                                                                         | Effort |
| ----------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------ |
| **Get the app verified by Google**        | A plain "Sign in with Google" for everyone | Review by Google, privacy policy, homepage on our own domain, demo video. The app would own the OAuth client | L      |
| **Small server plus secret iCal address** | Paste one address, nothing to deploy       | Read-only, so no booking. Breaks the "no backend" rule                                                       | M      |

## Integrations and platform

These come from the original brief and the README roadmap.

| Idea                              | Notes                                                                                               | Effort |
| --------------------------------- | --------------------------------------------------------------------------------------------------- | ------ |
| **Sync between devices**          | Through the user's own Google Drive app-data folder, with no backend. Today: JSON export and import | L      |
| **Outlook calendar**              | A new implementation of the calendar provider interface                                             | L      |
| **Todoist, Google Tasks, Notion** | Shown as "coming soon" in Settings; the connector interface exists                                  | L      |
| **Local or on-device AI**         | Review tasks without sending anything out                                                           | L      |
| **Android app (TWA)**             | Wraps the existing PWA                                                                              | M      |
| **Accounts or Google sign-in**    | Only if sync needs them                                                                             | L      |

## Product Owner features

- Meeting notes
- Sprint preparation
- Weekly review. It could show what was finished, in line with "Done today"

## Still to check in real use

- The Apps Script link with a real Google account, on a computer and on a phone.
- The copy-paste AI review with real assistants (ChatGPT, Claude, Gemini, Le Chat).
- The own-key AI review with each provider. OpenAI and Mistral browser access was never verified.

## How we will choose

The app has no analytics, on purpose, so the signals come from using it and talking to users.

| What we see or hear                           | Look at first                 |
| --------------------------------------------- | ----------------------------- |
| "I plan my day, then I don't do it"           | Batch 1                       |
| "I stopped opening it", "it stresses me"      | Batch 2                       |
| The same tasks come back every day            | Batch 3                       |
| Users give up while connecting their calendar | Google Calendar connection    |
| "I want it on my phone and my computer"       | Sync between devices          |
| "My tasks are already in another tool"        | Todoist, Google Tasks, Notion |

### Feedback log

Add one line per piece of feedback. This repository is public: no names or personal details.

| Date | Feedback | Related idea |
| ---- | -------- | ------------ |
|      |          |              |
