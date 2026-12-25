# Workout notification and Android Live Updates

How Tafra's workout notification works, what was wrong up to v1.1.164, and
how to test it on a phone. Code: `mobile/android/app/src/main/java/com/usefgamal/fitnessos/timer/`.

## Audit of #360, #364, #366 (v1.1.158 to v1.1.164)

| Finding | Where | Effect |
| --- | --- | --- |
| The workout was split over two notification ids: 9101 (rest timer and set clock, foreground service) and 9102 (workout card and Rest over). Every rest cancelled 9102 and posted 9101; every rest end removed 9101 (`STOP_FOREGROUND_REMOVE`) and posted 9102. | `RestTimerService.end`, `WorkoutCard.hide` | The Live Update was torn down and rebuilt at each rest boundary, so the chip and lock screen entry restarted. |
| Rest over was always a custom `RemoteViews` card (`DecoratedCustomViewStyle`), and every phone before Android 16 got colorized custom cards. | `postDone`, `customRest`, `showSet`, `WorkoutCard.post` | Android can't promote a custom view, so Rest over was never a Live Update; the dark card stayed. |
| #364 added the extra `android.ongoingActivityNoti.automation`, and #366 put it on the rest countdown too. | `samsungLive()` | This is One UI's route for Gemini acting in another app. One UI then showed Tafra's pill with Gemini's header ("Gemini I..."). It isn't a Live Update, and Tafra still didn't appear in Settings > Notifications > Live notifications. |
| Nothing checked `canPostPromotedNotifications()`, `hasPromotableCharacteristics()` or `FLAG_PROMOTED_ONGOING`. | everywhere | Nobody could tell whether a post was promoted. |

### Samsung

- One UI 8 and 8.5 promote third-party Live Updates only for apps on Samsung's own allowlist. Any other app shows a normal notification unless the user turns on **Developer options > Live notifications for all apps**.
- That allowlist also decides who appears in **Settings > Notifications > Live notifications**. No app code can add itself there.
- `Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS` may not resolve on Samsung; Tafra then opens the app's notification settings.
- Sources: Android's [Live Update guide](https://developer.android.com/develop/ui/views/notifications/live-update); a One UI 8.5 report on another app ([vlr-gg #418](https://github.com/static-var/vlr-gg/issues/418)); the Gemini branding of the automation extra ([gymlog #39](https://github.com/raja2102598/gymlog/pull/39)); Samsung's own live-notification keys need an allowlisted package ([akexorcist](https://akexorcist.dev/live-notifications-and-now-bar-in-samsung-one-ui-7-as-developer-en/)).

Tafra does not claim Now Bar support on any Samsung firmware until a phone shows it.

## Design (v1.1.166)

```
RestTimerService statics + WorkoutCard statics   (state lives here, as before)
            │  WorkoutNotifier.snapshot()
            ▼
     WorkoutNotif.State  ──map()──▶  WorkoutNotif.Model   (pure Java, JVM tests)
            │                                │
  WorkoutNotifier.tier() ─▶ pickTier()       ▼
  (API level, notifications on,     WorkoutNotifier.build(): one NotificationCompat
   channel importance,              builder, standard templates only, tier decides
   canPostPromotedNotifications)    promotion / ProgressStyle / buttons
            │
            ▼
   notify(9101) or startForeground(9101): one id for the whole workout
            │
   verify(): FLAG_PROMOTED_ONGOING + hasPromotableCharacteristics → prefs "live_update"
```

- **One id.** The workout card, rest, set clock and Rest over are states of notification 9101. The rest service lets go of it with `STOP_FOREGROUND_DETACH` and the next state updates it in place. The old 9102 is only cancelled once (a copy left by v1.1.164).
- **Tiers**, by capability, never by brand:
  - **A**: Android 16+ and `canPostPromotedNotifications()`. `setRequestPromotedOngoing(true)`, `ProgressStyle` with the exercise symbol as tracker, chronometer chip or `setShortCriticalText`.
  - **B**: everything else with notifications on. Same title, text and clock, `setProgress` bar, up to three buttons.
  - **C**: the channel turned down to silent (LOW/MIN). Title, exercise, clock, tap to open.
  - **NONE**: notifications off; the app's own banner says so.
- Never `setColorized`, never custom views, channel `rest_timer_v2` is DEFAULT importance, no group summary, always a content title.
- Rest over alerts once on the `rest_done` (or `rest_done_silent`) channel in the same notification, then returns to the silent channel.
- Rest (v1.1.167, Route A mockup): header "Rest · next set", title = the exercise up next, text = the set line, and a `ProgressStyle` bar with one segment per set (2-10 sets, parsed from "Set N of M"): earlier sets full, the next one fills with the rest. Lifting, set clock and Rest over use the same per-set segments.
- `ExerciseSymbol` maps exercise names to 15 bundled vectors (`res/drawable/ic_ex_*.xml`), so it works offline.
- Settings > Training > Rest & workout shows the tier, the last promotion result and the phone (`RestTimer.liveStatus()`), with a button for Android's Live Updates switch (`openLiveSettings`).
- Talabat look (v1.1.170, option B, mockup in the project's notif-talabat-2026-12 files): the bold title says the moment ("Next set at 7:42 PM", "Rest paused · 1:01", "Set 3 of 4 going", "Go · Set 3 of 4"), the text is "exercise · rest of the set line", no sub text. On every Android 16 phone that shows buttons (Tier A, and Tier B when Live Updates are off), when the app sends `marks` (where each exercise ends, in sets), the bar is the whole workout: one segment per exercise, a point at each end, a tick start icon, a flag end icon, the tracker icon is the exercise. Buttons: rest +15 s and Skip (Resume and Skip when paused), set clock Done set, Rest over Log set (or Start set) and +30 s, lifting Pause (Resume). Open is gone: a tap opens the workout. Standard ProgressStyle allows icons only at the start, end and tracker; the points between are dots.

## Log sets from the lock screen (v1.1.209, off by default)

Settings > Training > Rest & workout. Off, the buttons are exactly the ones above.

- **On**, the workout card carries the current exercise's sets (`lib/lockLog.js`), so Log set (Start set for a hold) also shows before the first set, after Skip rest and with auto rest off. Supersets, pyramids, an armed drop set and a paused workout have no Log set. An unknown weight says "Tap to set the weight".
- After a tap: a short buzz, "Set 2 logged: 60 kg × 8", "Rest until 7:42 PM" and **Undo set** until the next log. The last set of an exercise rests before the next one, which can be logged there once the app has sent its numbers.
- **Undo set** queues its own entry; the app finds the set by its logged time and leaves it if it was edited. The button goes once the newest set in the app is another one or has other numbers.
- **Guards** (`LockLog.java`): Log set waits 0.7 s after Rest over appears and 2 s after another log; +15 sec and Pause wait 0.7 s when they take a tapped button's place. A button's intent names its workout, exercise and set in the data URI, so an old one does nothing.
- **Order**: a card or rest the app sent before it read the newest tap (`seen`) is ignored.
- Buttons start a service, which stock Android allows without unlocking. Not yet checked on One UI.

## Phone test (needs a real phone; CI can't run it)

Before testing, note what Settings > Training > Rest & workout > Workout notification says (state + phone line).

| # | Step | Expect (tier A) | Expect (tier B/C) |
| --- | --- | --- | --- |
| 1 | Start a workout, leave the app | One notification: exercise, set line, workout clock, sets bar, Pause workout / Open workout. Chip in the status bar. | Same content, standard look, no chip |
| 2 | Log a set (rest starts) | **Same** notification turns into the rest: Next: exercise, set line, countdown, bar fills; +15 sec / Pause / Skip rest | Same, without chip |
| 3 | +15 sec | Countdown +15, bar keeps its place | Same |
| 4 | Pause, then Resume | Sub text "Workout paused", chip frozen, Resume; then counting again | Same |
| 5 | Skip rest | Back to the workout state in the same notification | Same |
| 6 | Let a rest end, screen locked | Same notification becomes Rest over: buzz (and sound if on), "GO", Log set / +30 sec / Open | Same |
| 7 | Change exercise in the app | Notification follows within a second | Same |
| 8 | Swipe the app away mid-rest | Countdown continues; Rest over still comes | Same |
| 9 | Finish the workout | Notification goes | Same |
| 10 | Notifications off for Tafra | No notification, the app's banner says so, nothing crashes | |
| 11 | Live Updates off for Tafra (Android 16) | Settings shows "switched off", notification is tier B | |

Never: two Tafra notifications at once, a blank card, a frozen clock, a dark custom card.

### Device status

| Phone | Status |
| --- | --- |
| Samsung Galaxy A55, One UI 8 (Android 16) | 17 Dec, v1.1.166: promoted. Status bar chip (counting), pinned card with ProgressStyle and the exercise photo, lock screen card and Now Bar pill all showed. Chip colour (blue) and the pill's layout are drawn by One UI, not the app. |
| Google Pixel, Android 16 | Not tested (no device). |
| Xiaomi / HyperOS | Not tested (no device). |
| Android 8-15 phone | Not tested (no device). Expect tier B. |
