# Tafra: what v1 is, and what it isn't

This is the scope for version 1: the build for a small pilot with friends, then Google Play. When a new idea comes up, check it against this page first. A "Won't now" item needs a written reason to move.

**The promise:** Tafra tells you what to lift and what to eat this week, and adjusts both as you go. Free, private, no coach needed.

This page is the one place for product decisions. Decisions from reviews are copied here; the details live in `docs/OWNER_DECISIONS.md`.

## Who it is for

- **People training on their own**, with different jobs, goals and schedules, each on their own phone. They pick a ready-made routine and follow a high-protein meal plan.
- **A small pilot first:** a few friends, then Google Play testers. The pilot's main person is a beginner or someone returning in the New Year. The journey that must work best is the first 14 days, from setup to the second weekly wrap-up, including a backup sent off the phone.
- **Not set up for vegetarians yet** (Help says so).
- One person per install, and one app version for everyone. Each person's data lives only on their phone. There are no accounts and no server.

## What v1 does

- **Plan and train.** A weekly plan picked from a small set of vetted routines, a guided workout screen with prefilled weights, a rest timer that also runs in the notification shade, History, Library and Stats.
- **Eat to the goal.** Calorie and macro targets from the person's profile and goal, the meal plan with ticks, and a weekly shopping list, and your own foods (numbers read from a photo of the food label, found again by scanning their barcode). Nutrition is this app's edge, so it is never traded away for gym-tracker features.
- **Stay safe.** A short screening on setup that switches off a calorie deficit, hides weight or caps protein when it should. Skipping the screening counts as "gated", not as "all clear".
- **See progress.** A goal card with the weight trend and a pace inside a safe band, a weekly streak with a free skip, and badges that never reward weight loss alone.
- **Keep the data.** Versioned data with automatic upgrades, snapshots before every upgrade or import, backups the person can save anywhere, and a reminder to back up.
- **Seasons.** Ramadan mode (suhoor and iftar slots, a capped deficit) and a maintenance phase after the goal.
- **Languages.** English, with every screen working right-to-left. Arabic text is deferred until after the pilot (decided 19 Nov 2026); every visible string already goes through `t()` so it can be added.

## How we ship it

- Signed APKs come only from tags, with one keystore and one app ID. Debug builds install beside the real app (`.debug`), never over it.
- Every tag that changes the data format is rehearsed on a real phone first: install the previous release, update over it, and compare the exports.
- Google Play, for testers first: the same build and key as the GitHub APK, so either installs over the other. Steps in `docs/play/README.md`.
- A pilot with 2-3 friends (including one Xiaomi/Redmi and one Infinix/Tecno phone) and a fix week come before the wide share.

## Won't now

These stay out of v1. They are "not now", not "never": each can be reopened later with a reason. Each one either needs a server, puts health data at risk, or costs more than it gives for a few friends.

- Food search or a food database. (Scanning a barcode to find a food you saved before shipped in 1.1.83 (#272); it looks only in your own foods, never online. Scanning a nutrition label, 1.1.182, reads the numbers off a photo on the phone.)
- Accounts, sync between phones, or any server.
- Several profiles on one phone.
- Leaderboards, or "streak at risk" push messages.
- Fiber hints.
- Crash-reporting SDKs, analytics or any telemetry. Bug reports are a text the person chooses to send.
- Device farms. Testing uses the pilot friends' real phones.

## Could, after v1

Graduation from the app, a co-op challenge, one points currency, accessory refreshes, a HIIT limit, refeed copy, vegetarian plans, a session-count rotation, a biometric lock, an APK size guard, and Health Connect IDs.

## Decided 24 Dec 2026

- A workout generator is in, moved out of "Won't now": "Build a workout for me" (one session for today), then "Build a plan for me" (a repeating week). The reason: 20 ready routines answer "which week should I follow", but nothing answered a rest day, a borrowed gym or "only 25 minutes". It is a rules engine over a hand-reviewed pool (`content/generator_pool.py`), not AI, and it goes through the same safety limits as the plan. The ready routines stay the main offer.

## Decided 10 Dec 2026

- No release freeze; keep merging. Recovery and mobility ship switched on.
- Arabic text stays deferred until after the pilot; every string still goes through `t()` and RTL keeps passing.
- Send backup will encrypt by default, with sending plain as a choice, once the restore test passes on two phones. Progress photos never leave the phone, for now.
- No list of Egyptian dishes. No core/optional split: every feature stays equal. No motivation feature is cut before the pilot; friends are asked which ones they noticed.
- Routines can keep being added. Session rotation starts small: Start marks this week's sessions not done yet.
- The pilot passes when 2 of 3 friends do 5 core tasks unaided on day 1, 2 of 3 train 2+ times a week in both weeks, no data is lost and no safety limit leaks. Measured without telemetry: watched tasks, the "Send my week" texts friends choose to send, and an exit interview.
