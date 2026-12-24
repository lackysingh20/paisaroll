# Admin console with a screen reader: a checklist

> **Status:** draft 1, 2026-12-26. **Nobody has run it with a real screen reader.** What you should hear was written from the local console's accessibility tree and keyboard focus in Chromium, and from the code.
> **For:** whoever has a Windows PC or a Mac. Allow about 40 minutes for one reader. The app's own list is [accessibility-device-checklist.md](accessibility-device-checklist.md).

## 1. Set up

| | Windows | Mac |
|---|---|---|
| Reader | NVDA, free from nvaccess.org | VoiceOver, built in: Command + F5 |
| Browser | Chrome | Safari |
| Next item | Down arrow | Control + Option + Right arrow |
| Next heading | H | Control + Option + Command + H |
| Next table | T | Control + Option + Command + T |
| Move in a table | Control + Alt + arrows | Control + Option + arrows |
| Press | Enter | Control + Option + Space |
| Stop talking | Control | Control |
| Turn off | NVDA + Q | Command + F5 |

In Safari, first turn on Settings → Advanced → "Press Tab to highlight each item on a webpage".

Use the local console, never the real one: a reader speaks members' details aloud, and every reveal is recorded. With Docker running, start each of these in its own terminal, from the repo root:

```bash
pnpm --filter @paisaroll/api exec tsx test/support/admin-dev.ts
```

```bash
pnpm dev:admin
```

Open `http://localhost:5173`. The members in it are made up; search for `9876543210`. It signs you in as an admin. For another role, put `ADMIN_DEV_ROLE=viewer` or `ADMIN_DEV_ROLE=support` before the first command.

## 2. The same on every page

1. The page has one main heading, and H reaches it.
2. Down arrow reads everything you can see, once each, in reading order.
3. Every button and link says what it does **and to what**: "Retry Data export 0823f34a, button", not "Retry".
4. A table says its name, and moving across a row says the column's name.
5. A field says its name, its hint and, when wrong, its error.
6. Something that is loading, saved or failed is spoken without you moving.
7. Masked details are never spoken in full. How the dots sound doesn't matter; the hidden digits must not be read.

## 3. Step by step

P is pass, F is fail.

| # | Do this | You should hear | NVDA | VoiceOver |
|---|---|---|---|---|
| 1 | Load the page, press Tab once, then Enter | "Skip to content, link". After Enter, reading goes on from "Find a user", past the navigation | [ ] | [ ] |
| 2 | Move through the navigation | "Main, navigation", a list of 7, and Users as the current page | [ ] | [ ] |
| 3 | A-01: search for `123` | You stay in the field; it is invalid, and the hint now says to enter all 10 digits | [ ] | [ ] |
| 4 | Search for `9000000000` | "No user with that number.", without moving | [ ] | [ ] |
| 5 | Search for `9876543210` | The result, without moving: the masked number, initials, date and status | [ ] | [ ] |
| 6 | Press the number in the result | **Likely to fail (S-1).** It should start at the heading "User", then the masked number | [ ] | [ ] |
| 7 | A-02: Tab to "Profile", then Right arrow | "Sessions & devices, tab, selected, 2 of 8". Tab then goes into that panel | [ ] | [ ] |
| 8 | Back on Profile, press "Reveal mobile number" | "Reveal mobile number, dialog", then the field "Why is this needed?" in the group Reason | [ ] | [ ] |
| 9 | Keep moving to the end of the dialog | You can't reach the page behind it. "Reveal" is unavailable until the note has 5 characters | [ ] | [ ] |
| 10 | Press Escape | You are back on the button "Reveal mobile number" | [ ] | [ ] |
| 11 | Open it again, type "ticket 123", press Reveal | You land on the Profile panel. Down arrow reads the full number, then "Shown until" and a time. **Check (S-3):** is it clear that something was revealed? | [ ] | [ ] |
| 12 | Sessions & devices → "Sign out everywhere", with a reason | The dialog says what will happen. Afterwards: "Signed out on every device." | [ ] | [ ] |
| 13 | Coins → adjust coins, type an amount | The new balance is read as you type, and you can follow it. Then Cancel | [ ] | [ ] |
| 14 | In the navigation, press "Privacy requests" | **Likely to fail (S-2).** It should say that the page changed | [ ] | [ ] |
| 15 | A-05: move across the first row | Column names; "Overdue by 3 h" in words, not only a colour; "Notes on Data export …" and "Retry Data export …" | [ ] | [ ] |
| 16 | Referrals: press Review on the first row | A dialog with a title, and it is clear which referral it is about. **Check (S-4)** | [ ] | [ ] |
| 17 | Config: edit, change a flag, press Review | You land on the review's heading; the table "Changes to publish" gives the old and new value. Cancel; publish nothing | [ ] | [ ] |
| 18 | Config: open a "Change history" | Says whether it is open or closed, and which setting it belongs to | [ ] | [ ] |
| 19 | Content: open an item, then its version history | The table's name, and which version is live | [ ] | [ ] |
| 20 | Audit log: put `abc` in User ID, press Filter | The error is spoken and you are in the User ID field | [ ] | [ ] |
| 21 | Audit log: press "Export CSV" | The browser says that a file was downloaded; the page itself says nothing. **Check (S-5)** | [ ] | [ ] |
| 22 | Staff: add a member with a made-up address ending in `@example.com` | The form is named "Add a staff member". Afterwards: "Added …" with the address and role | [ ] | [ ] |
| 23 | Stop the first terminal, then press "Users" and search | The error is spoken, and "Try again" is reachable | [ ] | [ ] |
| 24 | Start it again with `ADMIN_DEV_ROLE=viewer` and reload | Staff is gone from the navigation, and no Reveal button is offered | [ ] | [ ] |

## 4. What to look at first

Found while writing this, by keyboard in Chromium. Nothing is fixed yet.

| ID | What | Seen | Suggested fix |
|---|---|---|---|
| S-1 | Opening a member from the search result loses your place | Focus falls to the top of the page and nothing is announced | Move focus to the page's heading, as the views inside a page already do |
| S-2 | Changing page says nothing | Focus stays on the navigation link, no live message appears, and every page has the same browser title | A title per page, which is visible text and waits for the owner ([day four](../plans/status/lane-Q-2026-12-24.md), question 14), and focus to the heading as in S-1 |
| S-3 | A reveal isn't announced | Focus moves to the panel, whose name is only "Profile" | Decide after hearing it. Speaking the number by itself may be worse in a shared room |
| S-4 | "Review" on the referral list doesn't say which one | The button's name is only "Review"; the same row's IDs are in other cells | Name it as A-05 does: "Review" and the referral |
| S-5 | A finished CSV export isn't announced | Only a failure has a spoken message (read in the code) | Decide after hearing what the browser says |

## 5. Write the result here

| | Windows | Mac |
|---|---|---|
| Date, tester's initials | | |
| Reader and version | | |
| Browser and version | | |
| Commit tested | | |

For each fail, add a line: the step, what you heard and what you expected. Use only the made-up members: the repo is public. Severity is in [accessibility.md](../design/accessibility.md) §14.4.
