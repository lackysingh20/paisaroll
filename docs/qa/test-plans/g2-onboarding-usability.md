# G2 usability test script: quiz → reveal → Home

> **Status:** draft 1, 2026-12-16 · Written by WS7 (brief M3 item 14) · **A script, not results.** The business team runs the sessions (master plan §5.8 G2). Results and decisions go in §8, and the fixes go in WS7's status file.
> **What G2 checks:** whether 5 target users can go from first open to Home without help. Also whether they understand their money identity and plan, and how they react to the name "The High Roller" (D11).
> **Method:** moderated think-aloud, one person at a time, about 30 minutes. Five users find most of the big problems in a flow like this (NN/g, "Why you only need to test with 5 users").

## 1. Before the sessions (blocking)

- [ ] **Preview build.** An Android EAS preview build of `main` is installed on a mid-range phone. Not built yet: there's no `apps/mobile/eas.json` and no EAS project ID. The owner sets up the EAS project, then WS3 adds the build profiles (Expo docs: "Create your first build").
- [ ] **Server.** The build points at the staging API, with OTP working for each participant's phone number, or a test-number allowlist (WS2).
- [ ] **Clean start.** The app is uninstalled and reinstalled before each session, so the intro shows again.
- [ ] **Accounts.** Each participant gets a fresh account. Delete it after the session. The in-app screen isn't built yet, so use the web deletion page (W-01, `/web/privacy/delete/*`), which needs the participant's OTP, or ask WS2 to remove it.
- [ ] **Consent.** Each participant signs a recording consent. **PROPOSED:** screen and voice only, no face. Recordings are kept in the business's private storage, never in this repo. They're deleted after 90 days.
- [ ] **Their numbers.** Tell participants they may use rough or made-up numbers. Moderators never write a participant's real salary or other amounts into the notes; record "entered an amount", not the amount.

## 2. Participants (5)

Target users from master plan §3: salaried Indians, mostly 21–35, earning ₹15k to ₹1L+ a month in hand.

**PROPOSED mix:**
- at least 2 women and at least 2 men;
- at least 2 people under ₹40k a month and at least 1 over ₹1L a month (so someone is likely to see "The High Roller" or "The Money Master");
- at least 2 people outside Mumbai, Bengaluru and Delhi;
- at least 1 person who mainly uses the phone in Hindi or Hinglish;
- nobody who works in finance, at PaisaRoll, or on this app.

## 3. Moderator script

Read this aloud: "We're testing the app, not you. There are no wrong answers. Please say what you're thinking as you go. I can't help you during the tasks, but I'll answer questions at the end. You can stop at any time."

Moderators don't point at the screen or explain words. If someone is stuck for 60 seconds, ask "What would you do now?" If they're still stuck after 2 minutes, mark the task failed and help them move on.

## 4. Tasks

| # | Task (read aloud) | Screens | Success | Watch for |
|---|---|---|---|---|
| T1 | "Open the app and find out what it can do for you." | P-Intro, P-Welcome | Reaches the quiz on their own | Skips the intro? Reads the cards? |
| T2 | "Answer the questions about your money. Use rough numbers if you like." | P-Quiz1–5 | Reaches the reveal | Slider vs typing the amount; "Not sure" used and understood; in-hand salary understood; premium entered twice (step 2 and step 3)?; time per step |
| T3 | "Tell me what the app has told you about yourself." | P-Reveal | Can say their identity in their own words, and the next milestone | Do they wait for or skip the staged checks? Do they read the bars? Do they open "How we calculate"? |
| T4 | "Save your plan so you can come back to it." | P-Phone, P-OTP, P-Consent, P-Name | Reaches P-Setup | Hesitation at the phone number; reading the consents; the "I'm 18 or older" tick |
| T5 | "Set up the tracker and get to the main screen." | P-Setup, then P-GoalEdit or Home | Reaches Home | Salary date; "Money in your bank today" understood |
| T6 | "Add something you spent money on today." | P-Home, P-AddSheet, P-FirstSpend | One spend saved | Finds the add bar; reaction to the first-spend message; the notification prompt |
| T7 | "Where would you see your monthly plan? What is the Monthly Roll?" | P-Home, P-Level, P-Plan | Opens P-Plan; explains the Roll roughly | Taps the money-level card? Reads the Roll line? |

Skip path (one participant, **PROPOSED**: participant 5): at T2 ask "Imagine you don't have time for this now. What would you do?" Success: they find **Do it later** and reach Home with the **Find your money level** card.

## 5. Questions after the tasks

1. "In one sentence, what is this app for?"
2. "What did the app call you? What do you think that means?" Then show the five identity names in a row (The Rookie, The Grinder, The Strategist, The Money Master, The High Roller):
   - "Which one would you most like to be? Which would you least like to be?"
   - **The High Roller (D11):** "What does 'The High Roller' make you think of?" Note any link to gambling, showing off or spending a lot. Ask it the same way every time.
3. "Was any question in the quiz uncomfortable to answer? Which one, and why?"
4. "Did anything make you feel judged or rushed?" (product rule 5: no shame, no false urgency)
5. "Would you open this app again tomorrow? Why or why not?"
6. "Is there anything you expected to see and didn't?"

## 6. What to record per participant

- Task success: pass, pass with difficulty, or fail. Time on T2 and T3.
- Words or labels they misread, quoted exactly.
- Each problem, rated on the NN/g severity scale (0 = not a problem, 4 = must fix before launch).
- Their High Roller answer, quoted exactly.
- Any spoken number or score they expected to see. The app must not show one (plan §3 rule 1); note if they ask for one.

## 7. After the sessions

- The business team writes the findings in §8 within 2 working days.
- WS7 turns each finding with severity 3–4 into a fix, or into a question for the owner. A finding about "The High Roller" goes to the owner, because D11 is a business decision, and names live in config.
- Severity 1–2 findings are listed with the owner's keep or fix decision.

## 8. Results (filled in by the business team)

| P | Date | T1 | T2 | T3 | T4 | T5 | T6 | T7 | High Roller reaction | Top problems |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | | |
| 2 | | | | | | | | | | |
| 3 | | | | | | | | | | |
| 4 | | | | | | | | | | |
| 5 | | | | | | | | | | |

| # | Finding | Severity | Seen by | Decision (owner) | Fix (WS7 commit) |
|---|---|---|---|---|---|
| | | | | | |
