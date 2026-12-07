# Business source documents

> **The files listed here are not in this public repo.** They are kept, unchanged, in the private [`lackysingh20/paisaroll-business`](https://github.com/lackysingh20/paisaroll-business) repo at this same path (owner decision, 2026-12-07; [conflict log](../conflict-log.md) row 68). This index stays so the docs can cite each source and its checksum. Never add the files here: `.gitignore` and a local pre-push check refuse them.

These are the **original business documents, unchanged.** They were moved into this folder byte-for-byte on 2026-12-05, and the sha256 hashes below prove it.

- **Never edit, rename or reformat a file in this folder.**
- New versions from the business go to the private repo, with a new row here.

## When sources disagree

1. The owner's decisions (master plan §2) win.
2. After that, the newest source wins:

   | Rank | Source |
   |---|---|
   | 1 | PaisaRoll docs (3 Dec) |
   | 2 | paisaroll.com |
   | 3 | Shugyo site v6.5 |
   | 4 | Shugyo BRD / Journeys |

Every disagreement is recorded in [`../conflict-log.md`](../conflict-log.md).

## Status values

| Status | Meaning |
|---|---|
| Current | The newest source for its subject |
| Applies where not superseded | Still authoritative, except where a newer source or an owner decision overrides it |
| Reference | Background only; not a requirements source |
| Current (duplicate) | A second copy of a current file |

## Files

| File | Date | Status | Defines | Bytes | sha256 |
|---|---|---|---|---|---|
| `PaisaRoll_V1_BRD.docx` | 3 Dec 2026 | Current | Financial engine: 5 onboarding screens, 405 salary anchors, allocation formulas, Monthly Roll lifecycle, paise precision, hidden score with partial-credit table, top-3 recommendations, acceptance tests, release gates | 42,473 | `71a9b9b72cddab062b28fcc69be095f0a1686f487bb8d711e10a884b17e41249` |
| `PaisaRoll_V1_Financial_Identity.md` | 3 Dec 2026 | Current | Approved identities (The Rookie → The Grinder → The Strategist → The Money Master → The High Roller), eligibility caps, no numbers shown to users | 4,872 | `6087bb14dd29af8c601af607f8d479fbcc03d90ee3c837d56a3a982fe6564ed0` |
| `PaisaRoll_Bridge_Story_Logic.docx` | 3 Dec 2026 | Current | 20-plank bridge filled by identity; the obstacle shown is the highest-priority real gap | 38,122 | `fa395596f25815070ca91314a77ee3ed6446bdcfebcb3b3e6ac96b8718b16eaf` |
| `PaisaRoll_V1_Master_and_Tests.xlsx` | 3 Dec 2026 | Current | Sheets: Read me, Rules, City factors (15), Mumbai profiles (27), City salary master (405 rows), Scenario tests (16) | 32,005 | `07d6e20a1bb962da23d6f19b45e2c44197a616f9079e756454439bfd945dbac0` |
| `color.jpeg` | 5 Dec 2026 | Current | Core palette #FBFBFB · #E8F9FF · #C4D9FF · #C5BAFF | 33,052 | `2b9b5d9edcc14b37b1d375dd82970f40fea45ffef532582a0d923db9f9603771` |
| `color` | 5 Dec 2026 | Current (duplicate) | Byte-identical copy of color.jpeg without an extension | 33,052 | `2b9b5d9edcc14b37b1d375dd82970f40fea45ffef532582a0d923db9f9603771` |
| `Shugyo-BRD.pdf` | 29 Nov 2026 | Applies where not superseded | Full app spec (52 pp): OTP and consents, tracker, goals, bills, statement upload, analytics, coins, badges, themes, privacy, notifications, data model, APIs, jobs, compliance, NFRs, events, open questions (§20) | 5,536,085 | `dee3da84c3d1cbfda7a5c7e1437e9fad02e97419472b5f7367a140fb838f334e` |
| `Shugyo-App-Journeys.pdf` | 29 Nov 2026 | Applies where not superseded | Screen-by-screen flows (16 pp): the business-approved layouts | 7,134,556 | `778992d5921668d4962fdaf9c668efb8071b329ee53a9ebeec2dd756c52b14e4` |
| `Shugyo-Website-Design.pdf` | 29 Nov 2026 | Reference | Earlier website design | 3,856,389 | `4a9878d275c776ec3d0b984f8c015a5d7a7c6315d23dfe736f0dd9a15ec1b54f` |
| `index (2).html` | 29 Nov 2026 | Reference | Earlier website build | 2,791,966 | `ca0216913143e083dabf9ac9d288609e7517b6245e87f5a332720d7680b247f0` |
| `Shugyo-Website-v6.5.html` | 30 Nov 2026 | Applies where not superseded | Site v6.5: loans 'coming soon', Play billing with auto-renew, 5-a-day free voice limit, 20-calculator JS engine | 799,105 | `fc348aa71c857bfdd7b48ea0e6b48b3564eb7375f3dd67d7891205cbaf00d94d` |

## Verifying a file

```bash
shasum -a 256 docs/business/source/<file>
```
