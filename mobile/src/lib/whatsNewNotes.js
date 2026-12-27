// What changed, per released version, in the words a friend would use.
// Every release needs an entry for its version (the release build checks):
// one to six short lines on what a person will notice, newest version first.
// The version is the tag without the "v". lib/whatsNew.js decides which
// of these a phone still has to see.
export const WHATS_NEW = [
  {
    version: '1.1.211',
    items: [
      { icon: 'gear', text: 'Tafra speaks Arabic! Settings > App preferences > Language. "العربية" turns the whole app right to left.' },
      { icon: 'dumbbell', text: 'Exercises show the Arabic name first, with the English name under it for the gym.' },
      { icon: 'calendar', text: 'Meals, shopping list, widgets and the workout notification are in Arabic too.' },
      { icon: 'bulb', text: 'How-to steps are in Arabic for the exercises in the ready-made routines.' },
      { icon: 'info', text: 'Your history stays the same in both languages. Some safety and backup lines are still in English.' },
    ],
  },
  {
    version: '1.1.210',
    items: [
      { icon: 'search', text: 'Type an exercise in Arabic in the Library and it finds the move: "سكوات" finds every squat.' },
      { icon: 'info', text: 'Exercises you add with an Arabic name now follow your safety limits too, like "No jumping".' },
      { icon: 'gear', text: 'Behind the scenes: the app is ready for a full Arabic version. It comes in a later update.' },
    ],
  },
  {
    version: '1.1.209',
    items: [
      { icon: 'dumbbell', text: 'New setting: "Log sets from the lock screen". The workout notification then shows Log set between sets, not only when a rest ends.' },
      { icon: 'undo', text: 'Tapped by mistake? "Undo set" is right there until your next set.' },
      { icon: 'gear', text: 'It is off until you turn it on: Settings > Training > Rest & workout.' },
      { icon: 'info', text: 'Some phones may ask you to unlock first. Supersets and pyramid sets still need the app.' },
    ],
  },
  {
    version: '1.1.208',
    items: [
      { icon: 'dumbbell', text: '"Build a workout for me" is smarter: big lifts first, then the muscles that had the fewest sets this week.' },
      { icon: 'info', text: 'It tells you why with numbers, like "Chest, 3 of 6 sets in 7 days".' },
      { icon: 'swap', text: '"Try another" now goes through up to 5 numbered options.' },
      { icon: 'calendar', text: '"Build a plan for me" follows the same rules, so shoulders and arms get their share.' },
    ],
  },
  {
    version: '1.1.207',
    items: [
      { icon: 'upload', text: 'Coming from an iPhone? Import your Apple Health export: weight, waist, cardio, yoga and sport.' },
      { icon: 'check', text: 'It only fills days that are empty here, and "Remove last import" takes it all out again.' },
    ],
  },
  {
    version: '1.1.206',
    items: [
      { icon: 'person', text: 'See your muscles in 3D: tap "3D" on the body in Stats > Muscles, then turn it with a finger.' },
      { icon: 'chart', text: 'Tap a muscle on it for its sets or recovery, and one more tap shows your exercises for it.' },
    ],
  },
  {
    version: '1.1.205',
    items: [
      { icon: 'info', text: 'Long sentences are cut on Ramadan, Photos, Snapshots, Challenges and Settings pages.' },
      { icon: 'check', text: 'Start marks only the sessions you have done this week.' },
    ],
  },
  {
    version: '1.1.204',
    items: [
      { icon: 'user', text: 'Profile shows your protein, carbs and fat as rings, with your details in three groups.' },
      { icon: 'check', text: 'Habits come first. This week and Milestones fold away until you want them.' },
      { icon: 'waves', text: 'Intervals has Start right under the presets. The timings are under Adjust.' },
      { icon: 'heart', text: 'Recovery and the guided sessions have one main button: Follow along.' },
      { icon: 'cart', text: 'Finished shopping groups fold away, and meals show protein and time as tags.' },
    ],
  },
  {
    version: '1.1.203',
    items: [
      { icon: 'book', text: 'Routines are easier to compare: a name and two tags. Tap one for its week and to switch to it.' },
      { icon: 'trophy', text: 'History shows an icon for each kind of session and a PB tag on days you set a record.' },
      { icon: 'dumbbell', text: 'A past workout says how each exercise went against last time, right beside its sets.' },
      { icon: 'chart', text: 'An exercise page starts with your best set, your level and your chart. Records are one tap away.' },
    ],
  },
  {
    version: '1.1.202',
    items: [
      { icon: 'person', text: 'A new, more detailed body map: single muscles, in the shape of a trained body.' },
      { icon: 'check', text: 'Front, side and rear shoulders now light up apart, and so do the upper chest and the shins.' },
    ],
  },
  {
    version: '1.1.201',
    items: [
      { icon: 'home', text: 'Home is shorter: your week as seven circles, and rings for water, meals and habits.' },
      { icon: 'dumbbell', text: 'The workout card shows how many moves and minutes. Later in the day it offers to move the workout to tomorrow.' },
      { icon: 'steps', text: 'Steps, sleep and calories burned sit in one row.' },
      { icon: 'scale', text: 'The weight card shows how far to your goal. Tap + to log, or the card to see more.' },
      { icon: 'play', text: 'On training days, other sessions wait below your weight. On rest days they stay on top.' },
    ],
  },
  {
    version: '1.1.200',
    items: [
      { icon: 'chart', text: 'Stats > Muscles is one list: six groups with a dot for each muscle. Tap a group for its muscles, and a muscle for its exercises.' },
      { icon: 'calendar', text: 'Muscles that get few sets in your plan are under one line on the same page.' },
      { icon: 'dumbbell', text: 'Stats > Strength starts with the lifts that went up or down. Your records and main lifts are one tap away.' },
      { icon: 'trophy', text: 'Badges start with the one you are closest to.' },
    ],
  },
  {
    version: '1.1.199',
    items: [
      { icon: 'chart', text: 'Stats opens on your week, four numbers, four score rings and one chart. Tap any of them for the detail.' },
      { icon: 'calendar', text: 'History, the fitness test, your recaps and the training calendar are under More.' },
      { icon: 'scale', text: 'Stats > Body starts with your weight, three short tags and the chart. The "i" explains your pace.' },
      { icon: 'steps', text: 'Steps, sleep and resting heart rate are three tiles. Tap one for its 30 days.' },
    ],
  },
  {
    version: '1.1.198',
    items: [
      { icon: 'play', text: 'Bodyweight squats and alternating lunges now have a moving clip too.' },
      { icon: 'check', text: 'No pull-up bar at home? Pull-ups, chin-ups and dips are no longer offered as "body only".' },
      { icon: 'info', text: 'Some moves had the wrong tag: box jumps are not for beginners, and jumping split squats are not a stretch.' },
    ],
  },
  {
    version: '1.1.197',
    items: [
      { icon: 'play', text: '29 gym moves now show a real person doing the lift, like the bench press, squat, rows, curls and pull-ups.' },
      { icon: 'camera', text: 'Add your own photo or video to any exercise, not only the ones you made. It shows in guided sessions too.' },
      { icon: 'info', text: 'See who filmed the clips in Settings, About, Exercise clips.' },
    ],
  },
  {
    version: '1.1.196',
    items: [
      { icon: 'play', text: 'Moves with a moving clip now play it everywhere: on the exercise page, in All exercises and in your workout.' },
      { icon: 'timer', text: 'One clip plays at a time, and it stops when you lock the phone.' },
      { icon: 'check', text: 'With Reduce motion or a low battery, exercise pictures stay still until you tap them.' },
    ],
  },
  {
    version: '1.1.195',
    items: [
      { icon: 'check', text: 'On and off settings now look like switches. The round tick is only for picking from a list.' },
      { icon: 'info', text: 'Tap the small "i" beside a title in Stats to read how a number is counted.' },
      { icon: 'trend', text: 'Dates and numbers on the charts are bigger and easier to read.' },
    ],
  },
  {
    version: '1.1.194',
    items: [
      { icon: 'check', text: 'Plain words: "2-3 reps left" says when to stop a set, on the plan, in the workout and when you share your week.' },
      { icon: 'star', text: 'Quests is now called Habits. Your points and badges are the same.' },
      { icon: 'timer', text: 'Training times moved to Settings > Training. Meal times and reminders have their own page.' },
    ],
  },
  {
    version: '1.1.193',
    items: [
      { icon: 'check', text: 'The same number now reads the same on every page: weight to go, start weight, sleep, one-rep max and days trained.' },
      { icon: 'trend', text: 'Weight to go counts from your last weigh-in to your goal range, on Home and in Stats.' },
      { icon: 'dumbbell', text: 'Muscle names match everywhere: Upper back, Traps, Inner thighs, Outer thighs.' },
    ],
  },
  {
    version: '1.1.192',
    items: [
      { icon: 'calendar', text: 'New: Build a plan for me. Pick your days, goal, time and equipment, and get a whole week.' },
      { icon: 'dumbbell', text: 'You see each day and the sets every muscle gets before you switch to it.' },
      { icon: 'play', text: 'Find it at the end of Plan, Routines. Plans you use stay under Your plans.' },
    ],
  },
  {
    version: '1.1.191',
    items: [
      { icon: 'dumbbell', text: "New: Build a workout for me. Pick your time, muscles and equipment, and today's workout is ready." },
      { icon: 'check', text: 'It leaves sore muscles alone, follows your safety check, and you can swap any exercise or save the workout.' },
      { icon: 'play', text: 'Find it behind the arrow next to Start, on rest days, and under Your own workouts.' },
    ],
  },
  {
    version: '1.1.190',
    items: [
      { icon: 'upload', text: 'Import from FitNotes too: sets, timed holds and cardio, in Settings > Data & backups.' },
      { icon: 'dumbbell', text: 'Exercises another app calls something else now join yours, so "Barbell Squat" goes to Back Squat. Check the names before you add.' },
      { icon: 'check', text: 'Import the same app again later: only the new workouts and sets are added.' },
    ],
  },
  {
    version: '1.1.189',
    items: [
      { icon: 'search', text: 'Searching exercises in Arabic now finds your own Arabic names. Before, it listed every exercise.' },
      { icon: 'check', text: 'You can type numbers with Arabic digits (٦٢٫٥), and 62,5 is read as 62.5.' },
    ],
  },
  {
    version: '1.1.188',
    items: [
      { icon: 'bell', text: 'Tapping Log set twice in the workout notification now logs one set, not two.' },
      { icon: 'check', text: 'A set logged from the notification is kept even if your phone closes Tafra right after.' },
      { icon: 'lock', text: 'Your own exercise photos no longer show in the notification, so nobody sees them on your lock screen.' },
    ],
  },
  {
    version: '1.1.187',
    items: [
      { icon: 'upload', text: 'Import from another app: a new, clearer sheet for Strong and Hevy files, in Settings > Data & backups.' },
      { icon: 'undo', text: 'An import can be undone at once, or taken out later with "Remove last import". Workouts you changed stay.' },
      { icon: 'check', text: 'Pounds are read from the file, or you are asked, so 100 lb never becomes 100 kg.' },
      { icon: 'dumbbell', text: 'After an import, no weight is added until you have lifted it here.' },
    ],
  },
  {
    version: '1.1.186',
    items: [
      { icon: 'dumbbell', text: 'More groundwork for workouts made for you. The screen for it comes next.' },
    ],
  },
  {
    version: '1.1.185',
    items: [
      { icon: 'camera', text: 'Step-up and Side-lying Leg Raise now have a photo on their Library page.' },
      { icon: 'dumbbell', text: 'Groundwork for workouts made for you: 72 checked moves, each with its safety limits.' },
      { icon: 'check', text: 'Sore lower back, hip, shoulder, wrist or ankle? A few more moves are now swapped for gentler ones.' },
    ],
  },
  {
    version: '1.1.184',
    items: [
      { icon: 'check', text: 'Two workouts of your own with the same name both stay when you switch plan.' },
      { icon: 'check', text: 'Switching plans back and forth no longer fills "Your plans" with copies.' },
      { icon: 'dumbbell', text: 'Old workouts brought in from another app no longer fill in a heavy weight after a long break.' },
      { icon: 'check', text: 'Backup files are smaller, and bigger ones can be restored.' },
    ],
  },
  {
    version: '1.1.183',
    items: [
      { icon: 'camera', text: 'Scan a food label: a photo of the nutrition table fills in calories, protein, carbs and fat.' },
      { icon: 'check', text: 'Find it in "I ate something else" and "Add food". It works offline, but can’t read labels that are only in Arabic.' },
      { icon: 'camera', text: 'Scanning a barcode and taking a progress photo now open the camera itself, not a list of files.' },
    ],
  },
  {
    version: '1.1.182',
    items: [
      { icon: 'camera', text: 'Add your own photo or a short video to an exercise you added: open it in Library, then "Add your photo or video".' },
      { icon: 'dumbbell', text: 'It shows in Library, during the workout and in the workout notification. It stays on this phone and is not in backups.' },
    ],
  },
  {
    version: '1.1.181',
    items: [
      { icon: 'dumbbell', text: 'Training with your body weight only? Stats > Strength now shows your most reps and longest holds, and which moves are going up.' },
      { icon: 'chart', text: 'The This week tile counts your sets when you lift no weights, instead of saying "No sets yet".' },
    ],
  },
  {
    version: '1.1.180',
    items: [
      { icon: 'dumbbell', text: 'Triple progression adds the extra set for you: after 3×12 you get 4 sets, then back to 3 once the weight goes up.' },
    ],
  },
  {
    version: '1.1.179',
    items: [
      { icon: 'book', text: 'In the List workout screen, cardio sets show their distance or minutes, like 2.5 km or 20 min.' },
    ],
  },
  {
    version: '1.1.178',
    items: [
      { icon: 'calendar', text: 'Rotation mode (Plan > My week): today is the next session after the last one you did. Rest when you like.' },
      { icon: 'dumbbell', text: 'Choose how weights go up, for the plan or one move: double, linear, Greyskull, triple or add time.' },
      { icon: 'swap', text: 'Pick a backup for an exercise on Plan > Edit. Machine taken? One tap swaps it in, same sets and reps.' },
    ],
  },
  {
    version: '1.1.177',
    items: [
      { icon: 'heart', text: 'Heart rate for each set: wear your watch, and a workout in History shows the average and highest heart rate of every set.' },
      { icon: 'gear', text: 'Off until you turn it on in Settings > Health Connect. Tafra asks for heart rate only then.' },
    ],
  },
  {
    version: '1.1.176',
    items: [
      { icon: 'dumbbell', text: 'More than one gym? Add each in Settings > Training with its own bar, plates and dumbbells, then pick it before you start.' },
      { icon: 'dumbbell', text: "Machine weights: save a machine's weights (odd ones too, like 4.5 kg) from its ⋯ menu; -/+ and the advice stick to them." },
      { icon: 'timer', text: 'The screen can flash softly when a rest ends. Turn it on in Settings > Training.' },
      { icon: 'book', text: 'Pick List in Settings > Training to see every exercise in a workout as one short row with its sets.' },
    ],
  },
  {
    version: '1.1.175',
    items: [
      { icon: 'dumbbell', text: 'Pyramid sets: give each set in your plan its own reps and rest, like 12, 10, 8. The workout follows them.' },
      { icon: 'check', text: 'One-arm and one-leg moves say "each side", and kg lifted counts both sides. Change it per exercise.' },
      { icon: 'chart', text: 'Cardio logs speed, incline and distance (worked out from speed and minutes if left empty).' },
    ],
  },
  {
    version: '1.1.174',
    items: [
      { icon: 'trend', text: 'Stats > Strength shows Lift balance: your main lifts side by side, with a plain line when one is behind.' },
      { icon: 'dumbbell', text: 'See each main lift as times your body weight, from your latest weigh-in.' },
      { icon: 'trophy', text: 'Stats > Strength also shows everything you have lifted in total.' },
    ],
  },
  {
    version: '1.1.173',
    items: [
      { icon: 'camera', text: 'Every move now shows a real person: gym lifts, warm-ups, stretches, yoga and boxing. No more drawings or icons.' },
      { icon: 'play', text: 'Many yoga poses, punches, jumping jacks and high knees play as short moving clips. Reduce motion keeps them still.' },
    ],
  },
  {
    version: '1.1.172',
    items: [
      { icon: 'play', text: 'Six new sessions to follow along: Yoga flow, Shadow boxing, Core 15, Jump rope, Sweat 20 and Wake-up 10.' },
      { icon: 'book', text: 'Each one has 6 or more drill sets to pick from, with its own warm-up and cool-down.' },
      { icon: 'heart', text: 'Another sport: log football, swimming, cycling, tennis and more, with win or loss for matches.' },
      { icon: 'star', text: 'See all under Or do something else shows every session. Tap the star to keep up to 4 on Home.' },
      { icon: 'camera', text: 'Every move shows a picture: yoga poses, exercise photos, or a drawing of the session.' },
    ],
  },
  {
    version: '1.1.171',
    items: [
      { icon: 'play', text: 'Warm-ups and stretches in Follow along now show a picture for almost every move, so no more searching online.' },
      { icon: 'star', text: 'The picture swaps between the start and end of the move, so you see how it goes.' },
      { icon: 'flame', text: "The Plan's warm-up list and the list before you start show small pictures too." },
    ],
  },
  {
    version: '1.1.170',
    items: [
      { icon: 'bell', text: 'The workout notification is simpler: one bold line says when your next set is, one small line says what it is.' },
      { icon: 'dumbbell', text: 'Its bar is the whole workout, with a dot where each exercise ends and a flag at the finish.' },
      { icon: 'timer', text: 'Only the buttons you need: +15 s and Skip while resting, Log set when rest is over.' },
    ],
  },
  {
    version: '1.1.169',
    items: [
      { icon: 'bell', text: 'Rest over now chimes and buzzes with the screen locked too, not only with the app open.' },
    ],
  },
  {
    version: '1.1.168',
    items: [
      { icon: 'play', text: 'Home workout, recovery, cardio and padel have Start timing: a live clock with pause.' },
      { icon: 'bell', text: 'They show in your notifications like a gym workout: the next step, a bar of steps done, Pause.' },
      { icon: 'timer', text: 'In a home workout, ticking an exercise starts a short rest (1 min, 30 s after holds) before the next one.' },
    ],
  },
  {
    version: '1.1.167',
    items: [
      { icon: 'timer', text: 'The rest notification says Rest on top and shows the exercise up next without cutting it.' },
      { icon: 'dumbbell', text: 'Its bar has one part per set: done sets are full, the next one fills as you rest.' },
    ],
  },
  {
    version: '1.1.166',
    items: [
      { icon: 'timer', text: "Your workout is one notification from start to finish, in Android's own style." },
      { icon: 'dumbbell', text: 'It shows the exercise photo or a symbol, and a bar for your sets or rest.' },
      { icon: 'gear', text: 'Settings > Training says if your phone shows it as a Live Update.' },
      { icon: 'bell', text: 'Samsung One UI 8: turn on Developer options > Live notifications for all apps.' },
    ],
  },
  {
    version: '1.1.165',
    items: [
      { icon: 'heart', text: 'Home: each card in the other sessions deck now has its own picture: a push-up, a stretch, a run and padel.' },
    ],
  },
  {
    version: '1.1.164',
    items: [
      { icon: 'timer', text: 'Samsung phones: the rest countdown now reaches the lock screen pill and the status bar, like the workout clock already did.' },
    ],
  },
  {
    version: '1.1.163',
    items: [
      { icon: 'play', text: "Home's workout card is one simple row: tap it to open Start. The arrow keeps the options." },
      { icon: 'heart', text: 'Every workout starts with its warm-up as step one, with follow along.' },
      { icon: 'swap', text: 'Swiping the session deck on Home no longer flips to the next tab.' },
    ],
  },
  {
    version: '1.1.162',
    items: [
      { icon: 'timer', text: 'Samsung phones: the rest timer now asks One UI to show it in the status bar and the Now Bar, not only in the shade.' },
      { icon: 'dumbbell', text: 'Android 16: the workout card between rests is a live notification too, with the workout clock.' },
    ],
  },
  {
    version: '1.1.161',
    items: [
      { icon: 'play', text: 'Start is one simple button on Home, Start and Plan. Its arrow holds the rest.' },
      { icon: 'star', text: 'On the light look, Start buttons are soft, like the streak tag.' },
      { icon: 'heart', text: 'Other sessions on Start are colourful swipe cards. Gesture tips are gone.' },
      { icon: 'meals', text: 'Session, meal and library cards follow your colours, in light too.' },
      { icon: 'check', text: "Plan's ⋯ menu always opens on screen." },
      { icon: 'check', text: 'Home layout and modules are one page in Settings.' },
    ],
  },
  {
    version: '1.1.160',
    items: [
      { icon: 'dumbbell', text: "Home opens straight on today's workout: no more good-morning line." },
      { icon: 'heart', text: 'Other sessions sit right under it as a colourful card deck: tap to start, swipe for the next. On rest days a walk comes first.' },
      { icon: 'star', text: 'Swapping a meal shows the recommended ones as big photo cards you swipe through.' },
    ],
  },
  {
    version: '1.1.159',
    items: [
      { icon: 'star', text: 'Softer, rounder corners on every card, tile and list, and pill-shaped buttons.' },
      { icon: 'bolt', text: "The light round today's workout keeps going until you start." },
      { icon: 'star', text: 'A brighter glow at the top of Home, bigger routine cards with dots, and a bigger rank card.' },
    ],
  },
  {
    version: '1.1.158',
    items: [
      { icon: 'timer', text: 'Android 16: the rest timer is now a Live Update. The countdown shows in the status bar and on the lock screen.' },
      { icon: 'lock', text: 'It uses your phone\'s own notification style, with +15 sec, Pause and Skip rest.' },
    ],
  },
  {
    version: '1.1.157',
    items: [
      { icon: 'star', text: 'Polish: greys lean gently toward your colour, and fades at the edges look smoother.' },
      { icon: 'dumbbell', text: 'Exercise photos change without a flash between them.' },
      { icon: 'check', text: 'Buttons keep their words on one line, and a clear ring shows where you are with a keyboard.' },
    ],
  },
  {
    version: '1.1.156',
    items: [
      { icon: 'dumbbell', text: 'Library: swipe through the muscle groups as cards, each with its muscles lit.' },
      { icon: 'plus', text: 'Home: Other sessions open as a row of cards you swipe through.' },
      { icon: 'chart', text: 'Stats: choose your tiles. Hold them or tap Edit tiles to hide or reorder.' },
    ],
  },
  {
    version: '1.1.155',
    items: [
      { icon: 'flame', text: "The warm-up now follows today's exercises: swap a lift or make your own workout and the warm-up moves change too." },
      { icon: 'check', text: "Your own workouts get a warm-up too: an easy walk or bike, then a few moves for the muscles you train." },
    ],
  },
  {
    version: '1.1.154',
    items: [
      { icon: 'copy', text: "Start's arrow menu has Do your last workout again." },
      { icon: 'scale', text: 'Stats shows how much your weight changed since you started.' },
      { icon: 'camera', text: 'Log weight has a camera half for a progress photo; each meal has a quick Ate something else.' },
      { icon: 'bulb', text: 'Small tips for swiping between tabs, deleting a set and the app icon menu, gone once you know them.' },
    ],
  },
  {
    version: '1.1.153',
    items: [
      { icon: 'share', text: 'Share your rank card or an earned badge as a picture, in your own colours.' },
      { icon: 'trophy', text: 'A new best now shows as a shiny card on the finish screen, ready to share.' },
      { icon: 'star', text: "One light at a time on Home: after the workout it moves to a late meal or to water when you're behind." },
    ],
  },
  {
    version: '1.1.152',
    items: [
      { icon: 'moon', text: "Night look: after 9 PM (earlier before an early session) Home shows a quiet star sky and leads with tomorrow." },
      { icon: 'moon', text: "The bedtime reminder opens a Wind down screen: tomorrow's workout, when to be in bed, three small things to do first." },
      { icon: 'star', text: "Home's glow follows your day: calm blues on rest days, brighter once today's workout is done." },
    ],
  },
  {
    version: '1.1.151',
    items: [
      { icon: 'check', text: "Fixed: buttons no longer flash a bright halo when tapped (very visible in Mono calm), and the Start arrow presses smoothly." },
      { icon: 'play', text: "Short on time now starts the short workout in one tap. The light round today's card circles once, then rests." },
      { icon: 'check', text: "Fixed: a sheet opened from a Home card could open squeezed inside the card." },
    ],
  },
  {
    version: '1.1.150',
    items: [
      { icon: 'trend', text: "Stats opens on a glance grid: kg lifted this week by day, your week streak ring, heaviest set, sleep and weight change." },
      { icon: 'calendar', text: "Routines starts with big swipe cards of the plans that fit your week." },
      { icon: 'star', text: "Your rank and earned badges show as a shiny card that leans when you tilt the phone." },
    ],
  },
  {
    version: '1.1.149',
    items: [
      { icon: 'play', text: "Start workout has an arrow beside it: start the short version or change today's workout." },
      { icon: 'timer', text: "The full-screen rest timer has a quiet sky of drifting stars (dark theme)." },
      { icon: 'star', text: "Choice buttons squeeze softly when pressed, and a tip shows how to swipe a set to tick it until you've done it a few times." },
    ],
  },
  {
    version: '1.1.148',
    items: [
      { icon: 'star', text: "Home has a soft, slow colour glow at the top, and cards have smoother corners." },
      { icon: 'play', text: "A thin light circles today's workout card until you start." },
      { icon: 'home', text: "Cards rise gently into place as you scroll. All of it rests when Reduce motion is on or the battery is low." },
    ],
  },
  {
    version: '1.1.147',
    items: [
      { icon: 'star', text: "After a workout you see a muscle map of what you trained. Stats has a story-style recap of your month." },
      { icon: 'mic', text: "Tap the mic to say a set (\"60 kilos for 8\") or a food. Tafra fills the fields; you still tick." },
      { icon: 'drop', text: "Long-press the Tafra icon to start a workout, add water, log weight or open meals." },
      { icon: 'drop', text: "Add the Tafra water tile to Quick Settings: one tap adds 250 ml." },
      { icon: 'home', text: "Settings > Look > Home layout: move or hide Home's blocks. The top and tab bars are softly see-through." },
    ],
  },
  {
    version: '1.1.146',
    items: [
      { icon: 'trend', text: "Charts draw themselves in: the weight line sweeps across and the week bars grow up." },
      { icon: 'check', text: "Ticks change shape as you press them, and you can swipe the next set right to tick it." },
      { icon: 'timer', text: "The rest bar is now a calm moving wave while you rest." },
      { icon: 'trophy', text: "A new best flips in with a soft shine. Tab icons and empty pages draw themselves in." },
    ],
  },
  {
    version: '1.1.145',
    items: [
      { icon: 'star', text: "With Quests off, ranks and score lines are hidden too, not just badges and the streak." },
      { icon: 'trophy', text: "Bests on Stats show newest first. The top points badge is now Built to Last." },
      { icon: 'info', text: "Retired: the 3-sessions-a-week quest and the Belt notch badge. Anything you already earned stays." },
    ],
  },
  {
    version: '1.1.144',
    items: [
      { icon: 'timer', text: "Short on time? Tick About 30 minutes before you start: the first 2 or 3 exercises as planned, your plan unchanged." },
    ],
  },
  {
    version: '1.1.143',
    items: [
      { icon: 'meals', text: "Ate something else but don't know the numbers? Tap Smaller, Same or Bigger than the planned meal. It's saved as \"about\"." },
    ],
  },
  {
    version: '1.1.142',
    items: [
      { icon: 'trophy', text: "Push-ups, planks and other no-weight moves now set new bests: more reps, or a longer hold." },
      { icon: 'star', text: "An exercise's page shows its most reps in a set and its longest hold." },
    ],
  },
  {
    version: '1.1.141',
    items: [
      { icon: 'info', text: "Text size now goes up to 160% (Settings, Look), and every screen was checked at that size on a small phone." },
    ],
  },
  {
    version: '1.1.140',
    items: [
      { icon: 'lock', text: "Coming soon, once tested on two phones: Send backup will lock the file with a passphrase you choose." },
      { icon: 'info', text: "Import backup now asks for the passphrase of any locked backup, not only automatic ones." },
    ],
  },
  {
    version: '1.1.139',
    items: [
      { icon: 'heart', text: "After a break of 4 weeks or more, and every 6 months, Home asks if anything changed in your health answers." },
      { icon: 'person', text: "A pain note now leads somewhere: Set a limit on that area, and the note shows before that session next time." },
      { icon: 'info', text: "Pain noted two sessions in a row suggests seeing a doctor or physio. Your weights never change because of a note." },
    ],
  },
  {
    version: '1.1.138',
    items: [
      { icon: 'meals', text: "When your meal plan grows for a bigger calorie target, the extra comes from carbs and fat, not piles of protein." },
    ],
  },
  {
    version: '1.1.137',
    items: [
      { icon: 'moon', text: "Ramadan meals are now at least an hour apart, and your session is about 2 hours after iftar, an hour after the iftar meal." },
      { icon: 'heart', text: "If a health answer means fasting needs care, Settings > Ramadan suggests checking with your doctor first." },
    ],
  },
  {
    version: '1.1.136',
    items: [
      { icon: 'trophy', text: "Your week now ends with one change for the week ahead: a calorie step, a lighter week, the plan check-in, or keep going." },
    ],
  },
  {
    version: '1.1.135',
    items: [
      { icon: 'calendar', text: "In a recovery week, Plan and Home show the lighter sessions you will really do." },
      { icon: 'dumbbell', text: "Swaps never suggest moves like the guillotine or behind-the-neck press." },
      { icon: 'bell', text: "TalkBack reads each button on the rest timer notification clearly." },
      { icon: 'book', text: "History says when the app finished a session you left open, and Help answers \"I am travelling\"." },
      { icon: 'info', text: "Share a copy is gone: use Send backup to put your data somewhere safe." },
    ],
  },
  {
    version: '1.1.134',
    items: [
      { icon: 'home', text: "Back from a screen a reminder opened takes you Home instead of closing the app." },
      { icon: 'download', text: "On older Android phones, Export CSV opens the share sheet when it cannot save." },
      { icon: 'lock', text: "A backup made by a newer Tafra says to update the app, not that it is damaged." },
      { icon: 'scale', text: "A weight corrected in Health Connect updates that day, unless you changed it in Tafra." },
    ],
  },
  {
    version: '1.1.133',
    items: [
      { icon: 'meals', text: "Swapping a meal shows how much more or less it has than the one now." },
      { icon: 'cart', text: "The shopping list buys whole eggs, slices and pieces." },
      { icon: 'info', text: "Meals says when carbs and fat read low because a food had none given." },
      { icon: 'check', text: "Saving a food under a name you already saved tells you it updates it, and short barcodes are checked too." },
    ],
  },
  {
    version: '1.1.132',
    items: [
      { icon: 'calendar', text: "A paused week sends no workout reminders, and Home says the week is paused instead of asking about missed sessions." },
      { icon: 'undo', text: "Early in a new week you can still pause the week that just ended." },
    ],
  },
  {
    version: '1.1.131',
    items: [
      { icon: 'dumbbell', text: "Plans are grouped into Gym, Home, For your sport and Cardio, and each one says about how long a session takes." },
      { icon: 'star', text: "Best fit now says why it fits, including when a safety answer keeps you on beginner plans for now." },
      { icon: 'meals', text: "Foods saved while Hide calories was on are no longer counted in What you burn later." },
    ],
  },
  {
    version: '1.1.130',
    items: [
      { icon: 'info', text: "The app file you download is now called tafra-<version>.apk." },
    ],
  },
  {
    version: '1.1.129',
    items: [
      { icon: 'play', text: "Start marks each session of your plan as done this week or not done yet." },
    ],
  },
  {
    version: '1.1.128',
    items: [
      { icon: 'dumbbell', text: "In your first two weeks, workouts explain what RIR means where you first see it." },
      { icon: 'meals', text: "Refeed days only show if you're eating under maintenance, with a line on why." },
      { icon: 'book', text: "Help: what Tafra doesn't do, and a vegetarian answer. Report a bug or just send a note." },
      { icon: 'info', text: "Clearer words on weight, targets and plan names, and no meal rows in the week wrap-up with Meals off." },
    ],
  },
  {
    version: '1.1.127',
    items: [
      { icon: 'home', text: "Set up in the evening? Home no longer asks about today's session you couldn't have done." },
      { icon: 'check', text: "Closing \"I ate something else\" by mistake now asks before throwing away what you typed." },
    ],
  },
  {
    version: '1.1.126',
    items: [
      { icon: 'lock', text: "Send backup and CSV export now say plainly that the file isn't encrypted." },
      { icon: 'lock', text: "Privacy lists your Google account backup too, and only shows what this version has." },
      { icon: 'info', text: "Delete everything offers Send a backup first, so the copy leaves the phone." },
    ],
  },
  {
    version: '1.1.125',
    items: [
      { icon: 'meals', text: "If the lowest safe calorie target is above what you burn, your target is now maintenance, with a note in Profile." },
    ],
  },
  {
    version: '1.1.124',
    items: [
      { icon: 'meals', text: "With Hide calories on, \"I ate something else\" shows no calories either." },
      { icon: 'camera', text: "No photo reminder on Home while weight is hidden or Weight is off." },
      { icon: 'meals', text: "Before your profile is filled in, Meals shows what you ate, not a target that isn't yours." },
    ],
  },
  {
    version: '1.1.123',
    items: [
      { icon: 'heart', text: "If your safety answers call for an easy start, Tafra only picks or suggests beginner plans." },
    ],
  },
  {
    version: '1.1.122',
    items: [
      { icon: 'chart', text: "New mobility check in Stats > Fitness test: three quick moves that now count in your Mobility score." },
      { icon: 'star', text: "With a mobility check saved, the Mobility rank can go past B." },
    ],
  },
  {
    version: '1.1.121',
    items: [
      { icon: 'heart', text: "Your Recovery score now counts a light recovery day on a rest day, one a week, so it may dip until you log one." },
    ],
  },
  {
    version: '1.1.120',
    items: [
      { icon: 'heart', text: "Recovery in Start now stretches what your week worked hardest, in 10, 20 or 35 minutes." },
    ],
  },
  {
    version: '1.1.119',
    items: [
      { icon: 'bell', text: "Reminders are re-planned when you reopen the app after a flight or allowing exact alarms." },
      { icon: 'timer', text: "The rest timer in the shade uses less battery and can't crash in the background." },
    ],
  },
  {
    version: '1.1.118',
    items: [
      { icon: 'search', text: "Search finds moves by the names people use: RDL, OHP, push ups, pull-ups, curls, DB press." },
    ],
  },
  {
    version: '1.1.117',
    items: [
      { icon: 'play', text: "Start now lists every kind of session: your plan days, intervals, home workout, recovery, cardio and padel." },
      { icon: 'chart', text: "On Home, the weight card says when \"to go\" counts from your trend rather than today's weigh-in." },
    ],
  },
  {
    version: '1.1.116',
    items: [
      { icon: 'check', text: "Turning Quests off in Settings now also hides the streak chip on Home, the Badges tab and badge or rank pop-ups." },
    ],
  },
  {
    version: '1.1.115',
    items: [
      { icon: 'check', text: "A barbell lift that needs to drop back now stops at the empty bar, never under it." },
    ],
  },
  {
    version: '1.1.114',
    items: [
      { icon: 'check', text: 'Importing a backup now skips sets and weigh-ins with impossible numbers.' },
      { icon: 'check', text: 'A backup with an odd version number no longer resets your goals.' },
    ],
  },
  {
    version: '1.1.113',
    items: [
      { icon: 'heart', text: 'If your data file can\'t be read at start, it\'s kept in Snapshots, never saved over.' },
    ],
  },
  {
    version: '1.1.112',
    items: [
      { icon: 'check', text: 'Deleted a weigh-in or a set in History by mistake? Tap Undo in the bar that shows for 7 seconds.' },
      { icon: 'check', text: 'Taking a move out of a Plan day or your own routine also gives you Undo.' },
    ],
  },
  {
    version: '1.1.111',
    items: [
      { icon: 'meals', text: 'Meals is calmer: one card for calories and protein, then your meals as one list with a big tick.' },
      { icon: 'book', text: 'Tap a meal to see what is in it, swap it, open the recipe, cook twice or add food.' },
      { icon: 'plus', text: 'Snacks, drinks and supplements are one "Add something else" row at the end.' },
      { icon: 'chart', text: 'The last 7 days of meals moved to Stats, and the simple Meals view is gone.' },
      { icon: 'undo', text: 'Took off something you logged by mistake? Undo puts it back.' },
    ],
  },
  {
    version: '1.1.110',
    items: [
      { icon: 'share', text: 'Send backup: put a copy in your email, Drive or a chat with yourself, so it survives a lost phone.' },
      { icon: 'info', text: 'The backup reminder now counts only copies that left the phone, and Settings says when the last one did.' },
      { icon: 'check', text: 'If the phone won\'t save to Documents, Export backup opens the share sheet instead.' },
      { icon: 'book', text: 'Help has a new answer: what to do if you lose your phone.' },
    ],
  },
  {
    version: '1.1.109',
    items: [
      { icon: 'heart', text: 'Swaps keep your safety limits: no jumps, nothing that loads a sore spot, no advanced moves before you\'re ready.' },
      { icon: 'heart', text: 'More moves are swapped for an injury or pregnancy, like Hollow Hold, Goblet Squat, Chair Dip, Chin-up and Easy Run.' },
      { icon: 'timer', text: 'Intervals follow your safety check too: gentler rounds with no jumps, and a doctor note first when the check suggests one.' },
      { icon: 'check', text: 'Bodyweight home moves like Walking Lunge no longer ask you to add kg.' },
    ],
  },
  {
    version: '1.1.108',
    items: [
      { icon: 'heart', text: 'With calories hidden, Profile shows protein and macros, no calories, like Meals.' },
      { icon: 'heart', text: 'A kidney answer or a skipped safety check now keeps protein moderate at any body size, even before your profile is filled in.' },
      { icon: 'heart', text: 'With protein capped, plan meals use smaller portions of meat, fish and dairy.' },
      { icon: 'info', text: 'Restoring a snapshot asks first before it turns off a safety limit, like importing a backup does.' },
      { icon: 'check', text: 'Fixed: the "no room for a snapshot" message on import no longer crashes.' },
    ],
  },
  {
    version: '1.1.107',
    items: [
      { icon: 'info', text: 'Under the hood: newer Android building blocks (Capacitor 9). Everything should work the same.' },
    ],
  },
  {
    version: '1.1.106',
    items: [
      { icon: 'info', text: 'Behind the scenes: build tools updated. Nothing changes in how the app looks or works.' },
    ],
  },
  {
    version: '1.1.105',
    items: [
      { icon: 'check', text: 'Stats is calmer: Recovery now also shows the muscles not trained for a week, and the Library link lives on Plan.' },
      { icon: 'heart', text: 'Settings > Safety is one row to tap, and it says limits are on when only No jumping or an injury is.' },
      { icon: 'info', text: 'Restoring a backup asks first before it drops an injury area, like the other limits.' },
      { icon: 'timer', text: 'A cool-down or stretch you follow along can be saved to History, so it counts for Mobility practice.' },
      { icon: 'chart', text: 'Big calorie targets cap carbs at 5 g per kg; the rest goes to fat.' },
      { icon: 'calendar', text: 'With No jumping on, the day\'s focus line names the low-impact moves too.' },
    ],
  },
  {
    version: '1.1.104',
    items: [
      { icon: 'drop', text: 'Your water goal now follows your latest weigh-in (35 ml a kg), unless you set your own in Settings.' },
      { icon: 'chart', text: 'The workout saved card says when a session raised a score, like "Strength 61 → 62". Nothing shows when none moved.' },
      { icon: 'trophy', text: 'Lots of new badges at once? The card shows 3 and a link to the rest in Stats > Badges.' },
      { icon: 'check', text: 'The card no longer repeats your top new best, sets or volume.' },
      { icon: 'heart', text: 'Welcome back says how long you were away and where your Strength stands.' },
    ],
  },
  {
    version: '1.1.103',
    items: [
      { icon: 'check', text: 'Right after setup, Home types out one line with your plan: its days, the time and your first session. Just once.' },
      { icon: 'info', text: 'Tap the line to see it all at once. With reduced motion it shows in full straight away.' },
      { icon: 'timer', text: 'Setup now writes your training time the way your phone does, 12 or 24 hours, same as the time box.' },
    ],
  },
  {
    version: '1.1.102',
    items: [
      { icon: 'trophy', text: 'Strength, Stamina and Mobility practice can earn a rank from E to S on Stats.' },
      { icon: 'check', text: 'A rank comes from holding a score for 3 weeks, so one good week is not enough. It never goes down.' },
      { icon: 'chart', text: 'The score beside the letter is always today\'s. Tap it for the ranks and what is next.' },
      { icon: 'star', text: 'Quests keeps your points and badges, without the "Level" line.' },
    ],
  },
  {
    version: '1.1.101',
    items: [
      { icon: 'check', text: 'New tick in the safety check and Settings > Safety: "No jumping for now".' },
      { icon: 'play', text: 'With it on, jumps in your plan and in HIIT and Tabata become a low-impact version that counts the same.' },
      { icon: 'heart', text: 'Pregnancy and a sore knee or ankle now swap jumps too, in Intervals as well.' },
    ],
  },
  {
    version: '1.1.100',
    items: [
      { icon: 'check', text: 'At the end of setup you hold the Start button for 2 seconds to start your plan, with a small buzz.' },
      { icon: 'calendar', text: 'Above it, your plan in one line: your days and time, and "Miss one? Do the next one."' },
      { icon: 'info', text: 'With TalkBack or a keyboard it starts at once, and a quick tap offers a plain tap instead.' },
    ],
  },
  {
    version: '1.1.99',
    items: [
      { icon: 'check', text: 'The last setup screen lists your plan: workouts a week, session length, rest, calories and macros, water and goal date.' },
      { icon: 'drop', text: 'A new water goal comes from your weight (35 ml a kg) instead of 3 L for everyone.' },
      { icon: 'timer', text: 'Session times on Home and Plan now count your real sets and rest, so they match the plan.' },
      { icon: 'lock', text: 'Calories stay hidden on that screen when you chose to hide them.' },
    ],
  },
  {
    version: '1.1.98',
    items: [
      { icon: 'chart', text: 'Stats now opens with four body scores from 0 to 100: Strength, Stamina, Mobility practice and Recovery.' },
      { icon: 'info', text: 'Each one comes only from what you logged. Tap a score to see how it is worked out.' },
      { icon: 'check', text: 'Not enough logs yet? It says so, and tells you the one thing to log.' },
    ],
  },
  {
    version: '1.1.97',
    items: [
      { icon: 'person', text: 'Shorter first setup: your name is on the first screen, sex and age share one, height and weight share one.' },
    ],
  },
  {
    version: '1.1.96',
    items: [
      { icon: 'barbell', text: 'Bench, squat, deadlift and overhead press pages show your strength level for your bodyweight, from Starting to Elite.' },
    ],
  },
  {
    version: '1.1.95',
    items: [
      { icon: 'bell', text: 'New Bedtime reminder under Settings > reminders: 10 PM before a 7 AM session. Off until you turn it on.' },
    ],
  },
  {
    version: '1.1.94',
    items: [
      { icon: 'lock', text: 'Tafra no longer asks for internet access. Your data never leaves the phone.' },
    ],
  },
  {
    version: '1.1.93',
    items: [
      { icon: 'timer', text: 'New setup ends with an optional 6-minute fitness check: push-ups, squats and a plank.' },
      { icon: 'dumbbell', text: 'Your results show your level, Starting, Building or Strong, and the plan that fits it.' },
      { icon: 'gear', text: 'Retest any time from Settings > Training or Stats, and switch plans if a better one fits.' },
    ],
  },
  {
    version: '1.1.92',
    items: [
      { icon: 'check', text: 'Every choice you pick now looks the same: a soft fill with a thin edge, on chips, rest times, equipment and more.' },
      { icon: 'info', text: 'Corners match across the app, so cards, buttons and sheets feel like one set.' },
    ],
  },
  {
    version: '1.1.91',
    items: [
      { icon: 'heart', text: 'Where it hurts: tap the body map or the chips under it. Both stay in step, and picked areas show in amber.' },
    ],
  },
  {
    version: '1.1.90',
    items: [
      { icon: 'check', text: 'Behind the scenes: more checks on the rest timer, Health Connect and colours before each build.' },
    ],
  },
  {
    version: '1.1.89',
    items: [
      { icon: 'info', text: 'Delete everything now also clears what Android keeps for Tafra: the last rest, widgets and crash notes.' },
    ],
  },
  {
    version: '1.1.88',
    items: [
      { icon: 'heart', text: 'Health Connect: after Delete everything or a new install, new workouts no longer replace old ones there.' },
      { icon: 'heart', text: 'Workouts shared before are written again once, with only the session type and name as the title.' },
    ],
  },
  {
    version: '1.1.87',
    items: [
      { icon: 'cart', text: 'Shopping list: mark what you always have at home, like salt or oil, and it leaves the list every week.' },
      { icon: 'cart', text: 'Share the list as a message, with only what is still to buy.' },
    ],
  },
  {
    version: '1.1.86',
    items: [
      { icon: 'timer', text: 'The rest timer has −15 sec next to +15 sec, in the app and in the notification.' },
      { icon: 'timer', text: 'The rest you pick for an exercise is kept for next time.' },
    ],
  },
  {
    version: '1.1.85',
    items: [
      { icon: 'dumbbell', text: 'Tap a logged set to say how hard it was: Easy, Hard or All out.' },
      { icon: 'dumbbell', text: 'A set that was all out keeps the same weight next time, even at the top of the reps.' },
    ],
  },
  {
    version: '1.1.84',
    items: [
      { icon: 'trend', text: 'The calorie check-in works both ways: if you lose weight too fast, it offers to eat a little more.' },
      { icon: 'trend', text: 'Food added on top of meals now counts, so a slow week with lots of extras won’t cut your calories.' },
    ],
  },
  {
    version: '1.1.83',
    items: [
      { icon: 'info', text: 'Barcodes: save one with a food (scan it or type the number) and next time it finds the food for you.' },
    ],
  },
  {
    version: '1.1.82',
    items: [
      { icon: 'check', text: 'Supplements: add your own on Meals and tick them off each day.' },
    ],
  },
  {
    version: '1.1.81',
    items: [
      { icon: 'medal', text: 'Weight milestones: stops every 2 to 5 kg on the way to your goal, shown on Home and on the weight chart.' },
      { icon: 'medal', text: 'Passing one is counted from your trend, not a single weigh-in.' },
    ],
  },
  {
    version: '1.1.80',
    items: [
      { icon: 'info', text: 'Exercise charts: switch between 1RM, top set, volume and reps, over 3 months, 6 months, a year or all.' },
      { icon: 'info', text: 'Library: filter by equipment, for your own exercises and the photo list together.' },
    ],
  },
  {
    version: '1.1.79',
    items: [
      { icon: 'moon', text: 'Ramadan: Home shows a ring counting down to iftar, then to suhoor through the night.' },
      { icon: 'moon', text: 'The Today widget counts down too.' },
    ],
  },
  {
    version: '1.1.78',
    items: [
      { icon: 'info', text: 'Cook twice: make a meal double and tomorrow\'s same meal becomes the leftover.' },
      { icon: 'info', text: 'The shopping list buys double that day. Undo puts tomorrow back on the plan.' },
    ],
  },
  {
    version: '1.1.77',
    items: [
      { icon: 'info', text: 'Progress photos: your last photo of that pose shows faintly over the new one, so you can line it up.' },
      { icon: 'info', text: 'Every 4 weeks Home reminds you to take new photos. Tap the cross for a week off.' },
    ],
  },
  {
    version: '1.1.76',
    items: [
      { icon: 'info', text: 'Recovery now counts your hard sets: 1-2 sets need about a day, 3-9 two, 10 or more three.' },
    ],
  },
  {
    version: '1.1.75',
    items: [
      { icon: 'info', text: 'Spoken cues: intervals and stretches now say each move, rest and what comes next out loud, so your phone can stay on the floor.' },
      { icon: 'info', text: 'It uses your phone\'s own voice and works offline. Turn it off in Settings > Training > Sounds.' },
    ],
  },
  {
    version: '1.1.74',
    items: [
      { icon: 'info', text: 'New "Tafra week" widget: your week, sessions done and your streak, on the home screen.' },
      { icon: 'info', text: 'To add it, hold an empty spot on your home screen, tap Widgets, find Tafra and pick "Tafra week".' },
    ],
  },
  {
    version: '1.1.73',
    items: [
      { icon: 'info', text: 'Do this again: open a past workout in History and start it again today, with the swaps you made that time.' },
    ],
  },
  {
    version: '1.1.72',
    items: [
      { icon: 'info', text: 'Add food to any meal, on top of what you ate. A new Extra card holds snacks and drinks outside your meals.' },
      { icon: 'info', text: 'Same as yesterday: copy yesterday\'s meals onto today, all of them or just the ones you pick.' },
    ],
  },
  {
    version: '1.1.71',
    items: [
      { icon: 'info', text: 'Sick or away? Pause a week from Stats and your streak waits for you. 4 pauses a year.' },
    ],
  },
  {
    version: '1.1.70',
    items: [
      { icon: 'info', text: 'The first tour is six stops now, one per page. Help > Show the tour again still walks through everything.' },
      { icon: 'info', text: 'New here? Home has a card for habits and challenges. Tap Take a look, or the X to hide it.' },
      { icon: 'info', text: 'Data & backups waits a week before it checks your weigh-ins and meals.' },
      { icon: 'info', text: 'Small fixes: "1 weigh-in", the backup help points to the right menu, and Undo water only shows once there is some.' },
    ],
  },
  {
    version: '1.1.69',
    items: [
      { icon: 'info', text: 'Dumbbells and kettlebells go up 2.5 kg at a time, so the next weight is one you can find on the rack.' },
      { icon: 'info', text: 'After a deload, one miss at the lighter weight no longer drops it again.' },
      { icon: 'info', text: 'A very light weight is held instead of dropping to 0 kg.' },
      { icon: 'info', text: 'Your last recovery week is remembered after you switch plans.' },
      { icon: 'info', text: 'Shopping ticks stay with the list you ticked them on.' },
      { icon: 'info', text: 'A session logged later in the day goes into Health Connect at your evening time, not on top of the morning one.' },
    ],
  },
  {
    version: '1.1.68',
    items: [
      { icon: 'info', text: 'A cut with no goal date, or one that has passed, now uses the safe pace instead of maintenance. Meals asks you to pick a date.' },
      { icon: 'info', text: 'A new goal counts its pace from the day you set it.' },
      { icon: 'info', text: 'Recomp stays within 15% of maintenance, even after weekly cuts.' },
      { icon: 'info', text: 'After a goal, a held week in the step back up is added to the end instead of skipped.' },
      { icon: 'info', text: 'Meals logged as Other food no longer count toward the weekly calorie check.' },
      { icon: 'info', text: 'Watch calories only count days with 5,000 steps or more.' },
    ],
  },
  {
    version: '1.1.67',
    items: [
      { icon: 'info', text: 'Pop-ups close with an X in the corner. Done no longer sits on the Finish workout sheet, where it looked like Save.' },
      { icon: 'info', text: 'With TalkBack on, swiping stays inside the open pop-up or the tour, not on the page behind it.' },
    ],
  },
  {
    version: '1.1.66',
    items: [
      { icon: 'info', text: 'Add to a workout: on any exercise page, see it first, then add it to one or more workouts.' },
      { icon: 'info', text: 'Workouts you build now come along when you switch plans.' },
      { icon: 'info', text: 'A plan you changed is saved by itself when you switch away. Find it under Your plans in Routines.' },
    ],
  },
  {
    version: '1.1.65',
    items: [
      { icon: 'info', text: 'Challenges in Quests: 7 to 30 days, one at a time, like First Thing or Show Up.' },
      { icon: 'info', text: 'Fast and Strong shows up during Ramadan mode.' },
      { icon: 'info', text: 'Each week has one free miss, and a miss never sends you back to day 1.' },
      { icon: 'info', text: 'A short note on the first, middle and last day. At the end, keep its habit.' },
      { icon: 'info', text: 'New daily quests: make your bed, an evening review, one small discomfort.' },
    ],
  },
  {
    version: '1.1.64',
    items: [
      { icon: 'info', text: 'Quests now starts with Your habits. Training is always first and ticks itself when you finish a session.' },
      { icon: 'info', text: 'Add up to 3 more habits and tie each one to something you already do, like "After my workout: 10 min mobility".' },
      { icon: 'info', text: 'Each habit counts per week, with one free day. A missed day never breaks anything: the next day gets you back on track.' },
      { icon: 'info', text: 'Home shows your next habit under the workout, with a tick. Habits keep their Quest points.' },
    ],
  },
  {
    version: '1.1.63',
    items: [
      { icon: 'info', text: 'The workout header is shorter: one line says if you are lifting, resting or paused.' },
      { icon: 'info', text: 'Pause now pauses the workout and its rest together, from the app or the notification.' },
      { icon: 'info', text: 'The notification always shows the same sets and next exercise as the screen.' },
      { icon: 'info', text: 'Between rests it shows your workout clock, with Pause workout.' },
      { icon: 'info', text: 'The rest buttons are simpler: +15 sec, Pause and Skip rest. Change weight and reps in the app.' },
    ],
  },
  {
    version: '1.1.62',
    items: [
      { icon: 'info', text: 'The app icon now takes the colour you pick in Settings > Look > Colours.' },
      { icon: 'info', text: 'It changes after you leave Tafra. If it leaves your home screen, add it again from the apps list.' },
      { icon: 'info', text: 'The widgets and the rest timer in the notification bar follow your colour too.' },
    ],
  },
  {
    version: '1.1.61',
    items: [
      { icon: 'info', text: 'Tafra has a new look: Electric lime.' },
      { icon: 'info', text: 'Or pick Ocean blue, Royal gold, Mono calm or Desert sun in Settings > Look > Colours.' },
      { icon: 'info', text: 'Each one works in dark and light, and all text stays easy to read.' },
    ],
  },
  {
    version: '1.1.60',
    items: [
      { icon: 'info', text: 'The green oval behind the open tab is gone. The open tab now shows a bolder icon and its name.' },
    ],
  },
  {
    version: '1.1.59',
    items: [
      { icon: 'info', text: 'The tour now walks through every page: Home, Plan, Start, Meals, Library, Stats and Settings, and what each one does.' },
      { icon: 'info', text: 'Play it again any time from Settings > Help > Show the tour again.' },
    ],
  },
  {
    version: '1.1.58',
    items: [
      { icon: 'dumbbell', text: 'Ten new ready-made plans on Plan > Routines: barbell 5x5, strength and size, three-tier strength.' },
      { icon: 'dumbbell', text: 'At home: pull-up bar and floor, and a 20-minute circuit with no equipment.' },
      { icon: 'heart', text: 'Cardio: a plan from walking to a 5 km run, and a cardio fitness plan with easy days and intervals.' },
      { icon: 'trophy', text: 'For sport: padel player, football player and runner\'s strength, two short days a week.' },
    ],
  },
  {
    version: '1.1.57',
    items: [
      { icon: 'home', text: 'A new top bar on the main tabs: the Tafra mark, the page name and Settings. Tap the mark to jump back to the top.' },
      { icon: 'check', text: 'Scroll down and both bars slide away so you see more; scroll up a little and they come back.' },
      { icon: 'check', text: 'Swipe left or right between tabs and the tab highlight follows your finger.' },
      { icon: 'check', text: 'The bottom bar is calmer: only the tab you are on shows its name.' },
    ],
  },
  {
    version: '1.1.56',
    items: [
      { icon: 'play', text: 'After a workout, padel or a run, "Stretch what you trained" picks stretches for the muscles you just worked.' },
      { icon: 'play', text: 'Tap Follow along and each stretch plays with a timer, standing ones first, then the floor.' },
    ],
  },
  {
    version: '1.1.55',
    items: [
      { icon: 'check', text: 'One Library: the "Your exercises" and "All with photos" switch is gone. Every exercise with photos is there.' },
      { icon: 'check', text: 'Open a muscle and your own exercises for it sit at the top, with your best set.' },
    ],
  },
  {
    version: '1.1.54',
    items: [
      { icon: 'drop', text: 'New water widget: add 250 or 500 ml from your home screen without opening the app.' },
      { icon: 'drop', text: 'To add it, hold an empty spot on your home screen, tap Widgets, find Tafra and pick "Tafra water".' },
    ],
  },
  {
    version: '1.1.53',
    items: [
      { icon: 'check', text: 'Calmer sets: a done set is one line, and the next set has − and + for kg and reps right there.' },
      { icon: 'check', text: 'Tap the kg or reps number for the ruler, as before.' },
    ],
  },
  {
    version: '1.1.52',
    items: [
      { icon: 'check', text: 'Fixed: text no longer scrolls under the clock at the top or the buttons at the bottom of the screen.' },
      { icon: 'check', text: 'Fixed: the reps and kg buttons on the next set sit inside its green outline.' },
    ],
  },
  {
    version: '1.1.51',
    items: [
      { icon: 'check', text: 'Fixed: the app closed when the rest started after a set, since the new weight and reps buttons in the notification.' },
    ],
  },
  {
    version: '1.1.50',
    items: [
      { icon: 'barbell', text: 'Tap the kg or reps of your next set to pick them on a ruler you slide. You can still type the number.' },
      { icon: 'bell', text: 'Change the next set\'s weight and reps from the notification with −/+, while resting or after.' },
      { icon: 'book', text: 'Going into an exercise and back keeps what you had picked: Library tab, muscle, search, Stats tab, Plan day and Meals day.' },
    ],
  },
  {
    version: '1.1.49',
    items: [
      { icon: 'lock', text: 'Automatic backups are now encrypted for every folder. A folder on the phone can keep plain files if you choose.' },
      { icon: 'heart', text: 'If Health Connect permission is taken away, Settings says so. Workouts still sync when weight can\'t be read.' },
      { icon: 'moon', text: 'Turning off Watch numbers also hides the recovery line on Home.' },
      { icon: 'check', text: 'Data health counts automatic backups. Privacy says more about the lock screen.' },
    ],
  },
  {
    version: '1.1.48',
    items: [
      { icon: 'calendar', text: 'Missed a session yesterday? On a free day, Home offers to do it today, or let it go.' },
    ],
  },
  {
    version: '1.1.47',
    items: [
      { icon: 'dumbbell', text: 'On 2-day plans, Sunday\'s lifts go up again: a few days between sessions no longer counts as a break.' },
      { icon: 'trend', text: 'After a long break, the second session goes back to your old weight before adding more.' },
      { icon: 'barbell', text: 'Light dumbbells really drop when a weight is too heavy, and barbell curls go up by 2.5 kg, which you can load.' },
      { icon: 'check', text: 'A workout left open on an earlier day is finished for you, so today\'s sets keep today\'s date.' },
      { icon: 'heart', text: 'Swaps in a workout skip moves your injury limits rule out. "Per leg" and "per side" moves now count reps and seconds.' },
      { icon: 'home', text: 'Trained on a rest day? Home shows it, or lets you resume.' },
    ],
  },
  {
    version: '1.1.46',
    items: [
      { icon: 'lock', text: 'Saving is safer: two saves at the same moment can no longer remove the copy kept in the app\'s folder.' },
      { icon: 'undo', text: 'An import or restore stops if the phone is too full to keep a copy of what is there now, so there is always an undo.' },
      { icon: 'star', text: 'After a long gap, What\'s new shows the latest 5 versions; the rest are in Help & about.' },
    ],
  },
  {
    version: '1.1.45',
    items: [
      { icon: 'check', text: 'If your safety answers say no calorie deficit, the slow step back up after a goal stops: you eat at maintenance straight away.' },
      { icon: 'check', text: 'With calories hidden, the full meal plan shows no calories either, only protein, carbs and fat.' },
      { icon: 'check', text: 'With protein capped, the meal plan gives smaller meat, fish and egg portions, and says so if a day is still over.' },
      { icon: 'flame', text: 'Weekly calorie cuts now stop at the safe limit (25%, or the Ramadan limit), and a new goal direction starts fresh.' },
    ],
  },
  {
    version: '1.1.44',
    items: [
      { icon: 'calendar', text: 'A shorter Plan header: the plan, days a week, minutes and time on one line. Tempo is in the terms sheet (⋯) and the workout.' },
      { icon: 'dumbbell', text: 'Exercise rows name the muscles once, with the coloured group shape beside them.' },
      { icon: 'flame', text: 'The warm-up is one row that opens, so the exercises come first.' },
      { icon: 'book', text: 'Add to calendar and Exercise library are quiet links under Start.' },
    ],
  },
  {
    version: '1.1.43',
    items: [
      { icon: 'dumbbell', text: 'A calmer Home: today\'s workout shows its size and one Start button. The warm-up and muscles are on Plan.' },
      { icon: 'trend', text: 'The weight card shows four things: your weight, the change, the goal left and Log weight. The pace moved to Stats > Body.' },
      { icon: 'calendar', text: 'This week sits in its own card. Green now means done or today, not just a workout day.' },
      { icon: 'star', text: 'Steps join the Today tiles. Choose what Home shows from the link at the bottom.' },
    ],
  },
  {
    version: '1.1.42',
    items: [
      { icon: 'check', text: 'Clearer help when an update won\'t install: send a bug report from Settings > About instead of uninstalling.' },
      { icon: 'check', text: 'The old-WebView help page now says Tafra.' },
    ],
  },
  {
    version: '1.1.41',
    items: [
      { icon: 'bell', text: 'The reminder Battery fix now opens Tafra\'s own settings. Tap Battery, then Unrestricted.' },
      { icon: 'upload', text: 'Getting ready for Google Play: if you install Tafra from Play, Check for updates and Share Tafra use Play too.' },
    ],
  },
  {
    version: '1.1.40',
    items: [
      { icon: 'check', text: 'Behind-the-scenes updates to the app\'s building blocks. Nothing should look different.' },
    ],
  },
  {
    version: '1.1.39',
    items: [
      { icon: 'dumbbell', text: 'Gym mode is now on: during a workout the tab bar hides and Back pauses. Turn it off in Settings > Training.' },
      { icon: 'person', text: 'Exercises without a photo show the muscles they work in your workout list.' },
      { icon: 'check', text: 'The meal tick sits in the middle of its circle again.' },
      { icon: 'user', text: 'Setup is shorter for new phones: all safety questions on one screen, and the workout time on the last screen.' },
    ],
  },
  {
    version: '1.1.38',
    items: [
      { icon: 'search', text: "Text size starts from your phone's font size, and the two no longer add up to giant text. Change it in Settings > Look." },
      { icon: 'dumbbell', text: 'In a workout, the names of the coming exercises are easier to read.' },
      { icon: 'scale', text: 'Losing weight faster than planned no longer shows as a green win on Home.' },
      { icon: 'calendar', text: '"Your week" now ends with your next session, no longer says "4 of 3", and sending it to a friend is folded away.' },
    ],
  },
  {
    version: '1.1.37',
    items: [
      { icon: 'home', text: 'On a training day Home shows Today (water, meals) above your weight. On a rest day your weight comes first.' },
      { icon: 'meals', text: 'The simple Meals view now has a tick for each meal, so "meals eaten" on Home can fill up, and a Shopping button.' },
      { icon: 'check', text: 'In the exercise check-in, Keep is the main button and Swap is the outlined one.' },
      { icon: 'star', text: 'Less green on Plan, so Start stands out. Long tile names on Home wrap to two lines instead of being cut.' },
    ],
  },
  {
    version: '1.1.36',
    items: [
      { icon: 'play', text: 'Start on Home and Plan starts your workout in one tap, with Undo. It still shows the page first if there is a safety note or swap.' },
      { icon: 'check', text: 'A big "Log set" bar sits at the bottom of a workout, in thumb reach. After the last set it becomes "Finish workout".' },
      { icon: 'star', text: 'Finishing opens a sheet: pick Easy, OK, Hard or All out, and add a note only if something hurt.' },
      { icon: 'dumbbell', text: 'The current exercise no longer shows "3 × 6-8" twice.' },
    ],
  },
  {
    version: '1.1.35',
    items: [
      { icon: 'play', text: 'When a workout is due, these notes wait as a small line on Home, so Start is the first thing you see.' },
      { icon: 'download', text: 'Home shows one reminder line at a time, and the backup ask no longer shows twice in your first week.' },
      { icon: 'trophy', text: 'Badges from a workout now show on the "Workout saved" card. Other badges appear at the top, away from Start.' },
      { icon: 'flame', text: 'The "Workout saved" card tells you when that session kept your week.' },
    ],
  },
  {
    version: '1.1.34',
    items: [
      { icon: 'check', text: 'Tap a logged set to fix its kg, reps or kind. Delete is inside, so a wet thumb can\'t lose a set.' },
      { icon: 'trash', text: 'Delete workout moved into the ⋯ menu on the workout page.' },
      { icon: 'calendar', text: 'Home counts your week against your plan, like "2 of 3 training days · week kept". No more "3 of 2".' },
      { icon: 'medal', text: 'Badges reward training, not the scale: "5 kg down" is gone and bodyweight lifts use your heavier weight. You keep your badges.' },
      { icon: 'star', text: 'Quests: no cardio points, a kinder food habit, 6 of 7 days is enough. New phones start with Quests off.' },
    ],
  },
  {
    version: '1.1.33',
    items: [
      { icon: 'dumbbell', text: 'Exercises now show coloured tags for the muscles they work: Legs, Chest, Back, Shoulders, Arms, Core.' },
      { icon: 'check', text: 'Each tag also has its own shape, so you can tell them apart without the colour.' },
    ],
  },
  {
    version: '1.1.32',
    items: [
      { icon: 'scale', text: 'Stats > Body is shorter: your weight, change, goal and chart sit in one card, and Log opens a quick sheet.' },
      { icon: 'chart', text: 'Steps, sleep and heart rate share one card: tap a metric to see its chart.' },
      { icon: 'tape', text: 'Body measurements and every weigh-in have their own pages now.' },
      { icon: 'medal', text: 'Badges show what you earned, what is in progress and how close you are. Tap one for details.' },
    ],
  },
  {
    version: '1.1.31',
    items: [
      { icon: 'star', text: 'Tafra has three colours now: green for training, guava pink for meals, and Nile blue for recovery, water and sleep.' },
      { icon: 'check', text: 'Light mode uses the same bright green buttons as dark mode, with softer cards that lift off the page.' },
    ],
  },
  {
    version: '1.1.30',
    items: [
      { icon: 'bolt', text: 'New intro: the ط leaps along its slit and lands beside Tafra on Home. Full leap once a day, a quick jump after.' },
      { icon: 'check', text: 'With Reduce motion on, the intro is a short fade instead of nothing.' },
    ],
  },
  {
    version: '1.1.29',
    items: [
      { icon: 'bell', text: 'Open the "Rest done" notification to see the exercise photo and the set, change the weight with − and +, then tap Start set.' },
      { icon: 'timer', text: 'While a set is going the notification counts up. Tap Done set to log it and start your rest, all without opening the app.' },
    ],
  },
  {
    version: '1.1.28',
    items: [
      { icon: 'bell', text: 'Reminders show the same small green Tafra mark as the rest timer, instead of the full app icon.' },
    ],
  },
  {
    version: '1.1.27',
    items: [
      { icon: 'check', text: 'Swiping between pages no longer buzzes. Taps on the tab bar still do.' },
    ],
  },
  {
    version: '1.1.25',
    items: [
      { icon: 'waves', text: 'Intervals show a move with its photo each round, run in the notification and keep going when you leave the page.' },
      { icon: 'check', text: 'Interval sessions save to History by themselves. Stop early and you can keep the rounds you did.' },
      { icon: 'chart', text: 'Intervals, cardio, padel and home workouts now count on the muscle map and weekly sets.' },
      { icon: 'heart', text: 'After a short night your muscles stay recovering a day longer, and Body charts steps, sleep and heart rate from phone or watch.' },
    ],
  },
  {
    version: '1.1.24',
    items: [
      { icon: 'dumbbell', text: 'Make your own supersets with "Superset with next" in Plan > Edit, My routine, or More during a workout.' },
      { icon: 'flame', text: 'Warm-up sets for the first lift of each muscle, machines and dumbbells too. One tap logs them; they never count.' },
      { icon: 'drop', text: 'A Drop set button makes your next set about 20% lighter. A drop set counts as half a set in weekly sets.' },
      { icon: 'calendar', text: 'Pick your days a week in Routines to see the best fit. 5+ days: the Upper / Lower / Push / Pull / Legs week.' },
    ],
  },
  {
    version: '1.1.22',
    items: [
      { icon: 'star', text: 'The intro shows the logo with its real sharp shape, without a thick outline around it.' },
    ],
  },
  {
    version: '1.1.21',
    items: [
      { icon: 'star', text: 'A new, sharper Tafra logo on the app icon, the launch screen, the intro and notifications.' },
    ],
  },
  {
    version: '1.1.20',
    items: [
      { icon: 'person', text: 'The first-time setup and the guided tour use the same text sizes as the rest of the app.' },
      { icon: 'star', text: 'The intro on your very first open ends on the slogan, without a second line under it.' },
    ],
  },
  {
    version: '1.1.19',
    items: [
      { icon: 'dumbbell', text: 'One app for everyone. The Upper / Lower / Push / Pull / Leg plan is a routine anyone can pick; your current plan stays.' },
      { icon: 'info', text: 'A calorie deficit is at most a quarter of what you burn a day. If yours was bigger, your target goes up a little.' },
      { icon: 'upload', text: 'Your weekly wrap-up can be sent to any friend.' },
    ],
  },
  {
    version: '1.1.18',
    items: [
      { icon: 'calendar', text: 'The last setup screen shows your coming week, day by day, so you see the plan before you start.' },
    ],
  },
  {
    version: '1.1.17',
    items: [
      { icon: 'bulb', text: 'The full-screen rest timer shows a short tip for the break, like setting up the next set.' },
      { icon: 'book', text: 'Exercise pages have three tabs: Target, How to and Equipment, with other ways to train the same muscles.' },
      { icon: 'bell', text: 'Session reminders can have a different time on some days, or be off on a day, in Settings > Reminders.' },
    ],
  },
  {
    version: '1.1.16',
    items: [
      { icon: 'bell', text: 'Before Android asks about notifications, Tafra says what its reminders do for you.' },
    ],
  },
  {
    version: '1.1.15',
    items: [
      { icon: 'dumbbell', text: 'Pregnant? Moves on your back or belly, crunches and planks are swapped for safer ones, and Plan says what changed.' },
      { icon: 'check', text: 'Breastfeeding is its own safety question now, and a yes adds 400 kcal a day to your target.' },
      { icon: 'person', text: 'A yes to the injury question asks where it hurts, then swaps or leaves out moves that load that area.' },
      { icon: 'info', text: 'Kidney or diabetes answers add a short food note on Meals.' },
    ],
  },
  {
    version: '1.1.14',
    items: [
      { icon: 'user', text: 'First-time setup is now one question per screen, like a story: a bar on top, Back on every screen, and big cards to tap.' },
      { icon: 'scale', text: 'Pick your age on a wheel and your height and weight on a ruler, and see your goal drawn as a line with its date.' },
      { icon: 'check', text: 'Men are no longer asked about pregnancy or breastfeeding in the safety check.' },
      { icon: 'bulb', text: 'After setup, a short guided tour lights up each part of Home and the tabs. Play it again from Settings > Help.' },
      { icon: 'info', text: 'Every popup now dims the page behind it, including the new-badge card.' },
    ],
  },
  {
    version: '1.1.13',
    items: [
      { icon: 'bolt', text: 'A cleaner look: one set of text sizes, softer white text, and one meaning per colour.' },
      { icon: 'play', text: 'Start buttons are bigger, and finishing a workout shows your best set and when the next session is.' },
      { icon: 'chart', text: 'Stats > Body compares your weight with four weeks ago.' },
      { icon: 'trend', text: 'Progress bars, PRs and the goal card carry the Tafra mark\'s rising stroke.' },
      { icon: 'book', text: 'Empty screens show a small drawing and the one thing to do next.' },
      { icon: 'check', text: 'The save bar has a background again in the dark theme.' },
    ],
  },
  {
    version: '1.1.12',
    items: [
      { icon: 'calendar', text: 'Home shows your week at a glance: days trained, the plan ahead, and work sets so far.' },
      { icon: 'chart', text: 'Stats > Body shows what you burn, measured from your own month of meals and weigh-ins, beside the app\'s estimate.' },
      { icon: 'check', text: 'Meals shows the last 7 days: how much you logged and the days protein hit 90%.' },
      { icon: 'lock', text: 'Stats lists what unlocks next, and Settings > Data has a data health check.' },
      { icon: 'trend', text: 'The widget shows your trend weight and its change this week, and watch data is kept for 400 days.' },
    ],
  },
  {
    version: '1.1.11',
    items: [
      { icon: 'chart', text: 'The weight chart shows your trend line over each weigh-in, with kg and dates, 4 weeks to All, and a table view.' },
      { icon: 'calendar', text: 'Stats > Body adds weekly averages, steadier than any one day.' },
      { icon: 'user', text: 'Muscles shows hard sets a week over your last 4 weeks against the 10-20 range.' },
      { icon: 'barbell', text: 'Overview adds training days for 12 weeks and, on a cut, whether your lifts held up.' },
    ],
  },
  {
    version: '1.1.10',
    items: [
      { icon: 'barbell', text: 'Stats > Strength opens on your last 4 weeks against the 4 before: lifts up, held or down, and the biggest movers.' },
      { icon: 'check', text: 'After a workout, each lift shows up, held or down against the last time you did that session.' },
      { icon: 'trophy', text: 'The full records list is still there, one tap away under All records.' },
    ],
  },
  {
    version: '1.1.9',
    items: [
      { icon: 'trend', text: 'The weight card shows your pace as a range measured from your weigh-ins, and when you would reach your goal at that pace.' },
      { icon: 'dumbbell', text: 'Today\'s workout card shows what you lifted last time in that session.' },
      { icon: 'check', text: 'In a workout, each set shows last time\'s set under it, and once you tick it, how it compares.' },
    ],
  },
  {
    version: '1.1.8',
    items: [
      { icon: 'calendar', text: 'Plan shows the day you picked as a tab, and the Start button follows it: "Start Push today".' },
      { icon: 'undo', text: 'Swap lets you pick any of the 16 muscle groups, and no longer offers an exercise already in that day.' },
    ],
  },
  {
    version: '1.1.7',
    items: [
      { icon: 'person', text: 'Rotator cuff and hip flexors are muscles of their own, under Shoulders and Quads in the Library.' },
      { icon: 'search', text: 'Each muscle splits its list into Training and Stretches, and stretches carry a Stretch label.' },
      { icon: 'trend', text: 'Stretches no longer count toward weekly sets or recovery on Stats.' },
    ],
  },
  {
    version: '1.1.6',
    items: [
      { icon: 'trophy', text: 'Planks and other timed holds no longer show a made-up one-rep max or count towards records and kg lifted.' },
      { icon: 'chart', text: 'Strength\'s "New in 30 days" counts only records that beat an earlier best, not first sessions.' },
      { icon: 'trend', text: 'Weight and strength charts space points by date, so a week without a weigh-in looks like a week.' },
      { icon: 'chart', text: 'Sessions on Stats counts training days, the same as your streak, and muscle chips say they are about your plan.' },
    ],
  },
  {
    version: '1.1.5',
    items: [
      { icon: 'dumbbell', text: 'A plank, wall sit or other hold swapped into your plan now logs seconds, not reps.' },
      { icon: 'sunrise', text: 'Ramadan dates: a first day after the last one (or the other way round) keeps Ramadan on and moves the other date.' },
      { icon: 'person', text: 'Profile saves Build muscle or Keep my weight without a goal weight or date, and flags a goal on the wrong side.' },
      { icon: 'gear', text: 'Quests and Shopping say Monday when your week starts on Monday, and the Meals buttons fit at the biggest text size.' },
    ],
  },
  {
    version: '1.1.4',
    items: [
      { icon: 'check', text: 'Bodyweight moves like squats, lunges and pike push-ups can be ticked off without typing a weight.' },
    ],
  },
  {
    version: '1.1.3',
    items: [
      { icon: 'home', text: 'The Tafra icon now shows on your home screen, instead of the default Android icon.' },
      { icon: 'home', text: 'A leaner Tafra mark on the icon, the intro and notifications, and the line "Your next leap." under the name.' },
      { icon: 'trend', text: 'The weight card on Home shows your latest weigh-in big, with the trend just under it.' },
      { icon: 'home', text: 'Adding the widget shows a preview of it, and the Other sessions tiles on Home lost their stray white edges.' },
    ],
  },
  {
    version: '1.1.2',
    items: [
      { icon: 'play', text: 'Pages slide like a phone app: the old page moves away as the new one comes in, and tabs switch faster.' },
      { icon: 'plus', text: 'Log padel or recovery, see a recipe and change equipment in a sheet, without leaving the page.' },
      { icon: 'gear', text: 'New in Settings > Look: Reduce motion. Toasts can be swiped away, and Undo shows how long it stays.' },
    ],
  },
  {
    version: '1.1.1',
    items: [
      { icon: 'person', text: 'A more lifelike muscle map: smooth muscles on one body, with hands, feet, six-pack lines and outer hips.' },
      { icon: 'dumbbell', text: '16 muscle groups in Library, Stats and recovery, now with obliques, trapezius, lower back and abductors.' },
      { icon: 'book', text: 'All with photos in the Library opens on a By muscle list, with a small map and an exercise count.' },
    ],
  },
  {
    version: '1.1.0',
    items: [
      { icon: 'home', text: 'The app is now called Tafra (طفرة, a leap), with a new icon. Your data stays as it was.' },
      { icon: 'play', text: 'Smoother motion: cards grow into their page, tabs glide and sheets follow your finger.' },
      { icon: 'chart', text: 'Colour follows progress: bars go green at target and a new record sparks.' },
    ],
  },
  {
    version: '1.0.9',
    items: [
      { icon: 'home', text: "Home is clearer: the card says Today's workout, the session name is bigger, and the pace sits in the advice line." },
      { icon: 'chart', text: 'Numbers line up in neat columns, headings wrap evenly, and a slow page shows grey boxes while it loads.' },
      { icon: 'meals', text: 'Small fixes: Stats tabs fit their words, History no longer says Padel twice, and Home counts up when you add water.' },
    ],
  },
  {
    version: '1.0.8',
    items: [
      { icon: 'gear', text: 'Settings are simpler: six groups, and a search at the top to find any setting.' },
      { icon: 'play', text: 'Training settings fold into four parts, with rest times picked from a list.' },
      { icon: 'download', text: 'Data & backups is grouped, and Export CSV lets you pick workouts, body or meals.' },
    ],
  },
  {
    version: '1.0.7',
    items: [
      { icon: 'timer', text: 'When a rest ends, "Log set & rest" on the notification logs the set it shows and starts your next rest, without opening the app.' },
    ],
  },
  {
    version: '1.0.6',
    items: [
      { icon: 'dumbbell', text: 'New workout screen: each set is a row. Tap the reps or kg to change them, tap the tick to log it.' },
      { icon: 'timer', text: 'The top of a workout shows the time, the kg lifted so far and about how many kcal.' },
      { icon: 'barbell', text: 'Every exercise in a workout has a small photo. Tap it to see the move.' },
    ],
  },
  {
    version: '1.0.5',
    items: [
      { icon: 'trend', text: 'Weight steady for 3 weeks on a cut? Home offers a small calorie adjustment. You choose, and Meals can undo it.' },
    ],
  },
  {
    version: '1.0.4',
    items: [
      { icon: 'trophy', text: 'Reached your goal? Home offers maintenance: calories go up a little each week, so the weight stays off.' },
    ],
  },
  {
    version: '1.0.3',
    items: [
      { icon: 'dumbbell', text: 'Gym mode (Settings, Training): no tab bar during a workout, Log set at the bottom, Back pauses.' },
    ],
  },
  {
    version: '1.0.2',
    items: [
      { icon: 'info', text: 'Help in Settings: ten quick answers, like how to update, back up or move a session.' },
      { icon: 'lock', text: 'Privacy page: where every copy of your data goes, and Delete everything to start over.' },
      { icon: 'trend', text: 'Fitness test on Stats: push-ups, squats and a plank hold, to see how you improve.' },
      { icon: 'barbell', text: 'A bodyweight move\'s page shows its easier and harder versions.' },
      { icon: 'check', text: 'Bigger text up to 130% (Settings, Look), and TalkBack now says each set, record, rest over and meal.' },
      { icon: 'star', text: 'New on the app? Home shows five first-week steps that tick themselves as you go.' },
    ],
  },
  {
    version: '1.0.1',
    items: [
      { icon: 'star', text: 'What\'s new now lists every change since the version you had before, even if you skipped a few updates.' },
      { icon: 'timer', text: 'Planks and other holds now count seconds, not weight and reps.' },
      { icon: 'bell', text: 'Warm-ups show in the notification: the move and its countdown, and warm-up weights before a barbell lift.' },
    ],
  },
  {
    version: '1.0.0',
    items: [
      { icon: 'moon', text: 'Light theme: Settings, Look and modules, Theme. Pick Dark, Light or Match phone.' },
      { icon: 'barbell', text: 'Tap a logged set\'s number to mark it a warm-up, a drop set or to failure. Warm-ups don\'t count as work sets.' },
      { icon: 'calendar', text: 'Your week can start on Sunday or Monday (Settings, Times). Training at different times? Tick "My training time varies".' },
      { icon: 'book', text: 'Better plan suggestions: every plan now trains each muscle at least twice a week.' },
      { icon: 'check', text: 'After 8 weeks on a plan, Plan offers a check-in: a better plan if one fits, then keep or swap each exercise.' },
      { icon: 'sunrise', text: 'Ramadan mode: late meals stop at 23:30, a meal after midnight counts for last night, and a note after Eid.' },
    ],
  },
  {
    version: '0.9.9',
    items: [
      { icon: 'bolt', text: 'Logging a set feels instant, even with years of history.' },
      { icon: 'waves', text: 'Settings, Training, Vibration: Off, Light or Strong.' },
      { icon: 'trophy', text: 'Sunday wrap-up on Home: your sessions, sets and meal days for the week, and you can share it as a picture.' },
      { icon: 'heart', text: 'Back after a break? A welcome back card and a lighter first session instead of a broken streak.' },
      { icon: 'timer', text: 'Missed your session time? Home asks "Still time today?": start now, move it to tomorrow or skip.' },
    ],
  },
  {
    version: '0.9.8',
    items: [
      { icon: 'barbell', text: 'Weight jumps fit the move: 1 kg for small moves, 2 kg for dumbbells, and never much more than a tenth of the load.' },
      { icon: 'person', text: 'Push-ups, planks and other bodyweight moves grow by reps, then point you to a harder version.' },
      { icon: 'user', text: 'Setup asks if your day is mostly sitting, on your feet or physical work, so your calories start closer to right.' },
      { icon: 'meals', text: 'Meal portions now fit your own calorie target (carbs and fat change, protein stays). A ticked meal keeps its numbers for good.' },
      { icon: 'check', text: 'Settings, About shows a Data check line. It reads the same before and after an update if your data is safe.' },
      { icon: 'download', text: 'Settings, About has Check for updates, Back up now and install help for Samsung, Xiaomi, Infinix and Tecno.' },
    ],
  },
  {
    version: '0.9.7',
    items: [
      { icon: 'bolt', text: 'Your streak now counts weeks, not days. A week is kept with all your sessions but one, so one missed day never breaks it.' },
      { icon: 'medal', text: 'Badges and quests fit your goal: weight-loss rewards only show when losing weight is your goal.' },
      { icon: 'drop', text: 'The water quest uses your own water goal.' },
      { icon: 'star', text: 'Points live on the Quests page. Don\'t want quests? Switch them off in Settings, Modules.' },
    ],
  },
  {
    version: '0.9.6',
    items: [
      { icon: 'home', text: 'Home is shorter: today\'s session, your weight and today\'s numbers. The week is on Plan.' },
      { icon: 'play', text: 'During a workout, Pause, Finish and Discard are in one menu, with a Finish button after the last exercise.' },
      { icon: 'download', text: 'The backup reminder is now one thin line.' },
      { icon: 'heart', text: 'A quick safety check: seven yes or no questions, so no target can hurt you. Only the limits are saved, not your answers.' },
      { icon: 'barbell', text: 'Gaining or building muscle? Home shows the lift that grew most, under your weight.' },
      { icon: 'star', text: 'After an update, this note tells you what changed. You can open it again in Settings.' },
    ],
  },
  {
    version: '0.9.5',
    items: [
      { icon: 'meals', text: 'Ate something else? Log it on the meal with its calories and protein. Your foods are remembered.' },
      { icon: 'person', text: 'The muscle map is more detailed: a bigger chest, smaller traps, and split biceps, triceps and back.' },
      { icon: 'chev', text: 'Swiping between the five tabs now follows your finger.' },
      { icon: 'chart', text: 'Stats shows each muscle group as Low, On track or High, and you tap a row to edit it.' },
      { icon: 'book', text: 'Library opens on search, and Profile shows your targets first.' },
    ],
  },
  {
    version: '0.9.4',
    items: [
      { icon: 'trophy', text: 'Finishing a workout ends on a short summary: time, sets, total lifted and new bests.' },
      { icon: 'scale', text: 'Log your weight in one tap from the weight card on Home.' },
      { icon: 'dumbbell', text: 'Exercises have levels, and you can swap one for another that trains the same muscles.' },
      { icon: 'cart', text: 'The shopping list follows the meal options you picked.' },
    ],
  },
];
