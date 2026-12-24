# Keeping deletion requests through a database restore

> **PROPOSED. Nothing here is built.** Checked against `ws9/batch-9` on 2026-12-25. Related: [database-restore §6](runbooks/database-restore.md#6-after-any-restore), [retention §7](../compliance/retention.md).

## 1. The problem

A restore takes the database back to an earlier moment. A member who asked for deletion **after** that moment comes back as an ordinary live account with no request on it. They were told their account would be deleted on a date, and nothing will do it.

How far back a restore can go sets how much can be lost:

| Restore | Requests lost |
|---|---|
| Point in time | Normally minutes; the logs allow up to 7 days |
| Daily backup | Up to 24 hours for the newest one; 30 are kept |

What a restore does to each kind of request today:

| At the restore | Afterwards | Handled? |
|---|---|---|
| Asked before the restore point, still waiting | Still waiting | Yes |
| Asked before, erased after | Waiting again, day 30 past; the next hourly run erases it again | Yes, rehearsed |
| **Asked after the restore point** | **Live, no request** | **No. This note** |
| Asked before, cancelled after ("Keep my account") | **Waiting again: on day 30 the job erases an account its owner chose to keep** | **No. This note** |

The last row is the worse one: a lost request can be made again, and an erased account can't be brought back. The member is signed out by the restored request, so they would have to notice and keep the account a second time. The runbook doesn't mention it.

## 2. A copy already exists

The api writes a log line outside the database for both events, and has the facts needed:

| Log code | Fields | When |
|---|---|---|
| `deletion_scheduled` | time, `user_id`, `surface`, `reason` | After the request commits; again if the member asks again |
| `deletion_cancelled` | time, `user_id` | After the cancel commits |

Logs go to a log bucket in `asia-south1` and are kept 400 days, far longer than the 30 days a restore can reach back. They hold no phone number or name, and [retention §9](../compliance/retention.md) already covers IDs in logs.

So the missing pieces are not storage. They are:

1. **Nothing reads it back.** There is no script, and the runbook says so.
2. **A small hole.** The line is written after the commit. If the api instance dies between the two, the request is saved and the line isn't.

## 3. Recommendation

**Keep the log as the copy, close the hole, and write the script.**

| Part | What | Cost (**estimate**) |
|---|---|---|
| 1. Fill the hole | The hourly `privacy-requests` job logs one line, `deletion_waiting`, for each request still waiting: `user_id`, request ID, asked at, due at. A line lost at the moment of asking is replaced within the hour | About ten lines of code and a test. A few hundred short log lines an hour at most in V1 |
| 2. Put them back | A one-off entry file in the api image, run by hand like `rekey-phones`, with a list taken from the log | One entry file, tests, and a Cloud Run job in Terraform |
| 3. Rehearse | A request and a cancel after the restore point, added to `restore-drill.mjs` and the staging drill | Small |

No new cloud service, bucket or permission for the api. The person doing the restore needs to read logs, which they already do.

### What the script does

Input: the log lines from the restore point to the moment the api was stopped, plus one hour before it. For each member, in time order, only the **last** event counts:

| Last event | In the restored data | Action |
|---|---|---|
| Asked | Live | Start the deletion with the **logged** time, so day 30 doesn't move |
| Asked | Already waiting, or already deleted | Nothing |
| Cancelled | Waiting | Cancel it |
| Cancelled | Live | Nothing |
| Either | No such account (joined after the restore point) | Report it: nothing is left to delete |

- It uses the same functions as the app (`startDeletion` and the cancel), so sessions end and the audit row is written. The audit row says it came from a restore.
- **It sends no message.** The member had the notice the first time, and the date hasn't changed.
- It prints what it would do and changes nothing until it is run again with a confirm option.
- Running it twice changes nothing the second time.

### Where it goes in the runbook

After the epoch is raised, **before** `privacy-requests` runs and before the api is switched on. The order matters: §6 step 1 of the runbook says to run `privacy-requests` once before maintenance ends, and that run erases any account in the last row of §1 whose day 30 has passed.

## 4. Other ways, and why not

| Way | For | Against |
|---|---|---|
| **A separate log bucket with its own sink** | Can be locked so nobody can delete from it; only these lines | The lines are already in a bucket for 400 days. The lock also stops us shortening it if counsel asks. It doesn't close the hole |
| **One small file per request in a storage bucket** | Easy to read back | The api must write to two places in one request: if the second fails, either the member sees an error or there is a hole again. New bucket, permission, retention rule and one more place to erase |
| **A table in a second database** | Strong | A second database to pay for, back up and secure, for a few rows |
| **Asking members again** | Nothing to build | We would be asking someone who left to come back and leave again. It misses anyone who doesn't open the app |

If counsel wants a copy that can't be altered, the separate log bucket can be added later without changing anything above.

## 5. Limits

- **Log delay.** Lines can take a short while to appear. Read them a few minutes after the api is stopped, not at once.
- **Logs lost together with the database.** Both are in `asia-south1`; backups are in `asia-south2`. If the whole region is lost, the lines are lost too, and up to a day of requests with them. Copying logs to a second region would close that. It isn't proposed for V1.
- **Withdrawn consents have the same problem** and no ID in their log line, so this script can't restore them. That is a separate open question; if an ID is added there, the same script can do both.

## 6. Owner questions

1. **Use the log as the copy, with the hourly line and the script?** Recommended: yes, before the first real restore could happen, so before launch.
2. **Until it is built, add the cancelled-deletion warning to the restore runbook?** Recommended: yes, now. It is one paragraph and it prevents an erasure that can't be undone.
3. **For counsel:** is a member ID in the log, kept 400 days after the account is erased, acceptable as the record that deletion was asked for? Recommended: yes; it is the same ID and period as today's log lines.
4. **Send no second notice after a restore?** Recommended: yes, send none, because the date stays the same.
