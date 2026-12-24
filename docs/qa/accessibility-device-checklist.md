# Accessibility on a phone: a checklist per screen

> **Status:** draft 2, 2026-12-25. **Nothing here has been run.** The tests cover what code can show; this is what only a phone can.
> **For:** the owner, or whoever holds the phones. It is the hands-on form of passes A, B and D in the [audit plan](accessibility-audit-plan.md) §3–§5, which stays the G3 record. Known limits are in [accessibility-audit.md](accessibility-audit.md) §5–§7.
> The admin console has [its own checklist](accessibility-admin-checklist.md), for a computer.

## 1. Set up

Use a test account with made-up numbers. Don't record a real name, phone number or amount: the repo is public.

| Pass | Android | iPhone |
|---|---|---|
| **SR** Screen reader | Settings → Accessibility → TalkBack → on. Swipe right for the next item, double-tap to press, swipe down then right for the menu. Back: swipe down then left | Settings → Accessibility → VoiceOver → on. Swipe right for the next item, double-tap to press. Close a sheet: two-finger Z |
| **200** Large text | Settings → Accessibility → Display size and text → font size at its largest, about 200% | Settings → Accessibility → Display & Text Size → Larger Text → Larger Accessibility Sizes on, fourth step from the right, about 214% |
| **SW** Switch or keyboard | Settings → Accessibility → Switch Access, or a Bluetooth keyboard with Tab and Enter | Settings → Accessibility → Keyboards → Full Keyboard Access, with a Bluetooth keyboard |

Menu names differ a little between phones. Run SR in the light theme and 200 in the dark theme, so both get seen.

## 2. The same on every screen

Tick a screen's box only when all of these hold as well as its own line in §4.

**SR**
1. The screen opens on its heading, not on Close or Back.
2. Swiping right from the top reaches everything you can see, in the order you'd read it, once each.
3. Each control says a name and what it is: "Save, button".
4. Amounts are words: "two hundred fifty rupees", never "two five zero" or "rupee sign".
5. A save, an error or "You're offline" is spoken without you moving.
6. No score, rank or level number is ever spoken.

**200**
1. Nothing is cut off, overlapping or running off the side. Every amount is whole and on one line.
2. You can scroll to the main button, also with the keyboard open.
3. Turn the phone on its side, then back. The same holds.

**SW**
1. A ring shows where you are, on every control.
2. Every control can be reached and pressed, and you can always leave the screen.
3. Focus never starts on a Delete button.

**When something fails,** note the screen ID, the pass, the phone and its version, what you did, what you heard or saw, and a screenshot. Severity is in [accessibility.md](../design/accessibility.md) §14.4.

## 3. Check these first

They are new, or a test can't settle them. Allow about 30 minutes for both phones. This is the list for the release candidate (OQ-E); the owner decides when it is run. A [one-page version](accessibility-device-checklist-print.md) is there to print.

### 3.1 Before you start

1. Take one Android phone and one iPhone. Write down the model and the system version of each.
2. Install the build being checked. Write down its version, from the foot of the You tab.
3. Sign in to a test account with made-up numbers. It needs: a finished quiz, the tracker set up, one goal, one spend today, and one bill due this month.
4. Give the quiz one "Not sure" answer: You → Plan inputs → "Where does your money go?" → under Family, press Not sure → Done → Save.
5. Set the text size back to the phone's default and turn Reduce Motion off.
6. Turn the screen reader on: TalkBack on Android, VoiceOver on iPhone (§1 says where). **Next** below means swipe right with one finger. **Press** means double-tap anywhere.

For F1 to F5, after the last step wait two seconds without touching the phone, then listen to what is read and look at where the outline is.

### 3.2 Focus comes back (screen reader)

**F1. A sheet, closed**

1. Go to Spends. Press Next until you hear "What do you want to add?, button". That is the "+".
2. Press it. The sheet opens and its title is read.
3. Press Next until you hear "Close, button". Press it.
4. **Right:** the outline is on "+", and "What do you want to add?" is read. **Wrong:** the outline is at the top of the screen, or lands on "+" and then jumps.

**F2. A screen opened from the sheet**

1. On Spends, press "+", then "Add a spend".
2. On "Add a spend", press Close beside the title.
3. **Right:** once the screen has gone, the outline is on "+". **Wrong:** as F1.
4. Do the same from the "+" on Home, which lost its place until day five.

**F3. A badge**

1. On Home, press the coins at the top. Rewards opens.
2. Press Next until you reach the second badge under "Badges". Remember its name, and press it.
3. Press Next until "Close, button". Press it.
4. **Right:** the outline is on the same badge. **Wrong:** it is on the first badge, on the title, or nowhere.

**F4. A question before deleting**

1. Go to Goals and press the goal. Press Next until "Delete, button". Press it.
2. "Delete this goal?" is read. Press Next until "Keep it, button". **Don't press the other one.** Press "Keep it".
3. **Right:** the outline is on "Delete" again, and the goal is still there.

**F5. The level card on Home**

1. Go to Home. Press Next until you hear "You are The …".
2. Press Next once.
3. **Right:** you hear "Provisional, button" as a stop of its own. Press it: your "Not sure" answers open. **Wrong:** the chip is read as part of the card, or is skipped.

### 3.3 Focus comes back (keyboard)

**F6. The same as F1 with a keyboard**

1. Turn the screen reader off. Connect a Bluetooth keyboard. On the iPhone, turn on Full Keyboard Access (§1).
2. On Spends, press Tab until a ring is around "+". Press Space (iPhone) or Enter (Android). The sheet opens.
3. Press Tab until the ring is on Close. Press Space or Enter.
4. **Right:** the ring is around "+". **Wrong:** there is no ring, or it is somewhere else.

### 3.4 Three more, a minute each

**F7. "Needs internet" is spoken**

1. Screen reader on. Go to Spends → See all, beside "Upcoming bills".
2. Turn on flight mode from the quick settings, go back to Spends, and open the same list again.
3. **Right:** without touching anything, you hear that you're offline and then "Needs internet".

**F8. Split screen (Android only)**

1. Screen reader off. Set the text size to its largest. Open PaisaRoll in one half of the screen, with any app in the other.
2. Go to Spends → Insights → Past months and choose a month. If Home shows the weekly check-in, open that too.
3. **Right:** on every card you can scroll to Next and press it.

**F9. Reduce Motion, turned on part-way**

1. Text size back to the default. Log out, delete the app and install it again. The first intro card shows.
2. Without leaving the app for long, turn Reduce Motion on (Android: Remove animations), and come back.
3. **Right:** the card stands still, and doesn't come in again. Next changes the card at once, with no slide.

### 3.5 Write the result here

P is pass, F is fail. For a fail, add a line below the table: which step, and what you heard or saw.

| # | Android: model and version | Result | iPhone: model and version | Result |
|---|---|---|---|---|
| F1 | | [ ] | | [ ] |
| F2 | | [ ] | | [ ] |
| F3 | | [ ] | | [ ] |
| F4 | | [ ] | | [ ] |
| F5 | | [ ] | | [ ] |
| F6 | | [ ] | | [ ] |
| F7 | | [ ] | | [ ] |
| F8 | | [ ] | Not on iPhone | |
| F9 | | [ ] | | [ ] |

**About F1 to F4:** the app waits 0.1 s after a sheet and 0.6 s after a screen before it moves focus. Both waits are guesses until a phone confirms them. If focus lands and then jumps, or lands at the top, write down which; the fix is one number.

## 4. Screen by screen

A dash means the shared checks in §2 are enough for that pass.

### 4.1 First run and sign-in

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-SystemGate | A build older than the minimum version | The message is read at once; you can't swipe to the app behind it | The store button is reachable | You can't Tab to the app behind it | [ ] | [ ] | [ ] |
| P-Intro | First launch | "Card 1 of 3. Salary aayi." Listen to how the Hinglish sounds | Next and Skip on every card | Next, Back and Skip without swiping | [ ] | [ ] | [ ] |
| P-Welcome | After the intro | After a log-out elsewhere, the banner is read first | Both ways in are reachable | — | [ ] | [ ] | [ ] |
| P-Phone | Welcome → log in | A wrong number: the error is read and focus goes to the field. In flight mode, why Send is off | The disclaimer is whole | Type, then Enter sends the code. Tab: number, Send, and Close at the top | [ ] | [ ] | [ ] |
| P-OTP | Send a code | The wait is said in seconds, and only when you land on it, not every second. The code screen is still read although screenshots are blocked | All six digits are visible | Paste a code. After a wrong one, Enter tries again | [ ] | [ ] | [ ] |
| P-Consent | A new number | Each tick says what it is for and whether it is ticked. Terms and Privacy are separate rows | Every tick beside its own words | Space ticks a box | [ ] | [ ] | [ ] |
| P-Name | After consent | Email and invite code are said to be optional | — | — | [ ] | [ ] | [ ] |

### 4.2 Quiz, reveal and plan

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-Quiz1 | Start the quiz | "Step 1 of 5". The slider says rupees in words as you swipe up or down | "Close" and "Do it later" are both whole | Set the salary with no dragging. Enter in "Other regular income" goes to step 2 | [ ] | [ ] | [ ] |
| P-Quiz2 | Next | What is spent and left is said a moment after you stop typing, not on every key | — | Tab: each amount, then its None and Not sure. Enter in Lifestyle goes on | [ ] | [ ] | [ ] |
| P-Quiz3 | Next | The chosen chip says so | Long chips wrap inside their outline | Arrows or Tab reach each chip | [ ] | [ ] | [ ] |
| P-Quiz4 | Next | The target line is in words | — | — | [ ] | [ ] | [ ] |
| P-Quiz5 | Next | — | — | — | [ ] | [ ] | [ ] |
| P-Reveal | Finish the quiz | One short line while it checks, then your identity. The ladder says "you're here" on your row only | Amounts in the next steps | Skip during the checks | [ ] | [ ] | [ ] |
| P-HowCalc | Reveal, plan or level → how it's worked out | Opens on its heading. No weight or score. Closing returns to the link | Scrolls to Close | Escape closes it | [ ] | [ ] | [ ] |
| P-Plan | Home → your plan | Each row is one stop: name, then amount | Name above its bar | — | [ ] | [ ] | [ ] |
| P-PlanInputs | Plan → change my numbers | After Save, "Here's what changed" is read | — | — | [ ] | [ ] | [ ] |
| P-Level | Home → your level | The rings are one picture with a sentence, no count of rings | — | — | [ ] | [ ] | [ ] |
| P-LevelUp | A deposit or new numbers that raise the level | The new identity first. "See what's next" can't be reached before it can be seen | The buttons are reachable | Done works from the start | [ ] | [ ] | [ ] |

### 4.3 Home

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-Home | Sign in | Greeting, coins, streak, money left, add bar, level, in that order. Coins and streak say what they open | "Left until salary" with five or more digits: is the number on one line? (OQ-A) | The ring shows on the dark card too (it is known to be faint) | [ ] | [ ] | [ ] |
| P-Setup | "Set up" on Home or Spends | "Change salary date" says whether the days are open. In flight mode, "Needs internet" is spoken | — | — | [ ] | [ ] | [ ] |
| Salary and salary date | You → salary | As P-Setup; the confirm sheet returns to Save | — | — | [ ] | [ ] | [ ] |
| P-FirstSpend | Home with no spends | "Try it: Aaj 240 ka lunch" says that you can change it before saving | — | — | [ ] | [ ] | [ ] |
| P-NotifPrime | Comes up on Home | Both choices are read, neither pushed | Both buttons are reachable | — | [ ] | [ ] | [ ] |
| P-AnalyticsCard | Comes up on Home | As above | As above | — | [ ] | [ ] | [ ] |

### 4.4 Spends, bills and statements

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-Spends | Spends tab | Activity or Insights says which is selected. Each spend is one stop, with Edit and Delete in its actions | The amount goes under the name | Edit and delete without a swipe | [ ] | [ ] | [ ] |
| P-AddSheet | "+" | Each choice says why when it is off | Scrolls to the last choice | Escape closes it | [ ] | [ ] | [ ] |
| P-Entry | "+" → a spend | Amount, note, category, date, Save. Save with no amount: the error is spoken | Save with the keyboard open | Tab: amount, note, category, date, Save. Enter in the note saves; Enter in the amount doesn't | [ ] | [ ] | [ ] |
| P-VoiceText | "+" → several, or type in the bar | A line it can't read is spoken after you pause | Each spend's category and amount | — | [ ] | [ ] | [ ] |
| P-Balance | Home → Edit on the card | In flight mode, "Needs internet" is spoken | — | — | [ ] | [ ] | [ ] |
| P-EntryList | Spends → see all | The chosen filter says so. Days are read in full | — | — | [ ] | [ ] | [ ] |
| P-CyclePicker | The dates on Spends | The cycle you're in says so | — | — | [ ] | [ ] | [ ] |
| P-Bills | Spends → bills | "Mark paid" names the bill. The EMI prompt is read | The amount goes under the name | — | [ ] | [ ] | [ ] |
| P-BillEdit | A bill, or add one | Delete asks first, and doesn't start on Delete | Save with the keyboard open | — | [ ] | [ ] | [ ] |
| P-StmtUpload | "+" → statement | The password is said to be the file's. Reading and errors are spoken. "Needs internet" is spoken | A long file name is whole | Show and hide the password | [ ] | [ ] | [ ] |
| P-StmtPattern | After a statement is read | The chart is a title, a summary, then one stop per month | The chart scrolls sideways; amounts are whole | — | [ ] | [ ] | [ ] |
| P-StmtReview | Next | Each switch names its item. A different salary asks first, then returns to its switch | — | Space flips a switch | [ ] | [ ] | [ ] |

### 4.5 Goals

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-Goals | Goals tab | Name, percent, saved and target. A finished goal says "Goal Achiever" (two stops today, OQ-B). "Add money" is its own button | "Add money" is whole | "Add money" and the card are separate stops | [ ] | [ ] | [ ] |
| P-GoalDetail | A goal | − and + say the new date and monthly amount | Deposits are whole | The date without dragging | [ ] | [ ] | [ ] |
| P-GoalEdit | New goal | The two questions are read as labels | — | — | [ ] | [ ] | [ ] |
| P-Deposit | Add money | Offline, it says the money is waiting to sync. A milestone sheet is read, then the level-up if there is one | — | — | [ ] | [ ] | [ ] |

### 4.6 Insights, check-in and monthly read

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-Insights | Spends → Insights | Each bucket is one stop: spent, planned, status | Amounts under names | — | [ ] | [ ] | [ ] |
| P-Bucket | A bucket | Week, Month or Year says which is on | "Month" isn't broken in two | — | [ ] | [ ] | [ ] |
| P-CategoryMap | Insights → categories and buckets | A category says its bucket and whether its choices are open | — | — | [ ] | [ ] | [ ] |
| P-DayMap | Insights → day by day | A day says its date, how it went and the amount | Opens as a calendar today; the list is one press away (M11 changes that) | Reach a day and open it | [ ] | [ ] | [ ] |
| P-MoneyType | Insights → your money type | What is missing is in words while it's locked | — | — | [ ] | [ ] | [ ] |
| P-MoneyTypeReveal | The first time you get one | The type is the first thing said | — | — | [ ] | [ ] | [ ] |
| P-Grade | Insights → report card | "Overall grade", then each category with its grade and amount | — | — | [ ] | [ ] | [ ] |
| P-MonthlyRead | Insights → monthly read | "Card 1 of …" on every card; it never moves on by itself | One tile a row; Next is reachable | Next and Back without swiping | [ ] | [ ] | [ ] |
| P-CheckIn | Home → the check-in card | As the monthly read. Leaving returns to the card's button | As the monthly read | As the monthly read | [ ] | [ ] | [ ] |
| P-Share | Reveal, money type or monthly read → share | "Share card:" and the words on the picture | The picture's text is capped on purpose; the button isn't | — | [ ] | [ ] | [ ] |

### 4.7 Rewards and EMI

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-Rewards | The coins on Home | Balance, then "No cash value". A badge says locked or earned | Badges stay two to a row; names wrap | — | [ ] | [ ] | [ ] |
| P-BadgeSheet | A badge | Title and earned date are separate. Closing returns to the badge | Scrolls to Close | Escape closes it | [ ] | [ ] | [ ] |
| P-FreezeSheet | Rewards → get a freeze | The price is in coins, never rupees | Both buttons are reachable | — | [ ] | [ ] | [ ] |
| P-StreakSheet | The streak on Home | Closing returns to the streak | — | — | [ ] | [ ] | [ ] |
| P-CoinHistory | Rewards → history | Each row says earned, used or pending | — | — | [ ] | [ ] | [ ] |
| P-Themes | Rewards → themes | "Use" and "Buy" name the theme | — | — | [ ] | [ ] | [ ] |
| P-EMI | You → EMI calculator, or a bill | The EMI is said once, after you stop | The big amount on one line? (OQ-A). The range under each slider wraps | Set all three with no dragging | [ ] | [ ] | [ ] |

### 4.8 You

| Screen | Open it by | SR: listen for | 200: look at | SW: try | SR | 200 | SW |
|---|---|---|---|---|---|---|---|
| P-You | You tab | Each row says what it is set to | The letter in the circle is whole | — | [ ] | [ ] | [ ] |
| P-ProfileEdit | The card at the top | — | — | — | [ ] | [ ] | [ ] |
| P-PhoneChange | Profile → phone | As P-OTP | — | — | [ ] | [ ] | [ ] |
| P-Reminders | You → reminders | The chosen time says so. Closing returns to the time's row | — | Space flips a switch | [ ] | [ ] | [ ] |
| P-Privacy | You → privacy | Each delete names its statement | — | — | [ ] | [ ] | [ ] |
| P-Export | Privacy → download my data | That it's on its way is spoken | — | — | [ ] | [ ] | [ ] |
| P-Delete | Privacy → delete my account | What is erased is read before the code. The last sheet doesn't start on Delete | — | Escape keeps the account | [ ] | [ ] | [ ] |
| P-Help and P-FAQ | You → help, then an article | That nothing matches is spoken as you search | Call and WhatsApp are reachable | — | [ ] | [ ] | [ ] |
| P-Legal and licences | You → legal | — | Long names aren't squeezed | — | [ ] | [ ] | [ ] |
| P-Referral | You → invite | The code is read letter by letter, or can be copied | — | — | [ ] | [ ] | [ ] |

Not listed: P-RootWarning, P-Plus and P-PlusActive, which aren't built, and P-Splash, whose loading and retry view isn't built.
