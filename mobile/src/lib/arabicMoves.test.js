import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findsMove, inEnglish } from './arabicMoves.js';
import { blockedBy, safetyRules } from './exerciseSafety.js';
import { content } from './testContent.js';

const SS = content.training.safety_swaps;
const today = '2026-12-08';
const LIMITS = ['impact', 'pregnancy', 'knee', 'ankle', 'hip', 'lower_back', 'shoulder', 'elbow_wrist'];
const rulesFor = (limit) => ({
  ...safetyRules({ safety: { screen_version: 1, gates: {} }, profile: {} }, today, SS),
  limits: [limit],
});

test('names without Arabic letters come back as they are', () => {
  for (const n of ['Back Squat', '', null, undefined, 'Übung 3']) assert.equal(inEnglish(n), n);
});

test('every reviewed move gets the same answer by its Arabic name', () => {
  const names = Object.entries(SS.arabic);
  assert.ok(names.length > 100, `only ${names.length} names`);
  for (const limit of LIMITS) {
    const rules = rulesFor(limit);
    for (const [arabic, english] of names) {
      assert.equal(blockedBy(rules, arabic), blockedBy(rules, english), `${limit}: ${arabic} = ${english}`);
    }
  }
});

// What people type themselves, with a phone keyboard's spellings and joined
// words, beside the same move typed in English.
const TYPED = [
  ['حبل', 'Jump Rope'], ['جمبينج جاك', 'Jumping Jacks'], ['ضغط بالتصفيق', 'Jump Push-up'], ['لونجز', 'Lunges'], ['سكواتس', 'Squats'],
  ['ديد لفت', 'Deadlift Heavy'], ['شولدر برس', 'Shoulder Press'], ['كرنشات', 'Crunches'], ['سيت-أب', 'Sit-ups'], ['ليج بريس', 'Leg Press'],
  ['هاند ستاند', 'Handstand'], ['تريد ميل', 'Treadmill Run'], ['ثني الارجل', 'Leg Curl'], ['سكوات خلفي', 'Back Squat'],
  ['سكوات بالقفز', 'Jump Squats'],
  ['نط الحبل السريع', 'Fast Rope Jumps'],
  ['بيربي', 'Burpees'],
  ['قفز على الصندوق', 'Box Jumps High'],
  ['سكوات بالبار', 'Barbell Squat'],
  ['اسكوات', 'Squats'],
  ['القرفصاء', 'Squat'],
  ['لانجز بالدمبل', 'Dumbbell Lunges'],
  ['ديدليفت بالبار', 'Barbell Deadlift'],
  ['الرفعة الميتة', 'Deadlifts'],
  ['جود مورنينج', 'Good Mornings'],
  ['بنش بالبار', 'Barbell Bench Press'],
  ['بنش مائل لأسفل', 'Decline Bench Press'],
  ['تفتيح نائم بالدمبل', 'Dumbbell Lying Fly'],
  ['كرانش', 'Crunches'],
  ['سيت أب', 'Sit-ups'],
  ['بلانك طويل', 'Long Plank'],
  ['عقلة واسعة', 'Wide Pull-ups'],
  ['ديبس', 'Dips'],
  ['ضغط كتف بالبار', 'Barbell Shoulder Press'],
  ['ضغط الكتف فوق الرأس', 'Overhead Shoulder Press'],
  ['رفرفة أمامية بالدمبل', 'Dumbbell Front Raise'],
  ['بايسبس بالدمبل', 'Dumbbell Biceps Curl'],
  ['سكل كراشر', 'Skull Crushers'],
  ['جري في الحديقة', 'Park Run'],
  ['ليج برس', 'Leg Press Machine'],
  ['مد الأرجل على الجهاز', 'Machine Leg Extension'],
  ['سمانة واقف', 'Calf Raises Standing'],
  ['صعود الصندوق', 'Step Ups'],
  ['هيب ثرست بالبار', 'Barbell Hip Thrusts'],
  ['جسر الأرداف', 'Bridge for Glutes'],
  ['تجديف بالبار منحني', 'Bent Over Barbell Row'],
  ['كيتل بيل سوينج', 'Kettlebell Swings'],
  ['وقوف على اليدين', 'Handstand Hold'],
  ['كلين', 'Clean'],
  ['سناتش', 'Snatch'],
  ['سوبرمان', 'Superman'],
  ['تسلق الجبل السريع', 'Fast Mountain Climber'],
  ['فتح الورك على الجهاز', 'Hip Abductor Machine'],
];
test('a move typed in Arabic is stopped by every limit that stops it in English', () => {
  for (const [arabic, english] of TYPED) {
    const stops = (name) => LIMITS.filter((limit) => blockedBy(rulesFor(limit), name));
    assert.ok(stops(english).length, english);
    const missed = stops(english).filter((limit) => !stops(arabic).includes(limit));
    assert.deepEqual(missed, [], `${arabic} = ${english} [${inEnglish(arabic)}]`);
  }
});

test('a jump is a jump with the words joined on, and other words are not', () => {
  for (const n of ['والقفز', 'بالقفز', 'قَفْز', 'قفـــز']) assert.match(inEnglish(n), /jump/, n);
  for (const n of ['إطالة الصدر', 'مشي', 'تمرين أحمد', 'باب', 'نطاق الحركة']) assert.doesNotMatch(inEnglish(n), /jump|squat|curl/, n);
});

test('Arabic search finds moves that only have an English name', () => {
  const finds = [
    ['سكوات', 'Hack Squat'], ['سكوات بالبار', 'Barbell Full Squat'], ['بنش مائل', 'Incline Bench Press'],
    ['ضغط', 'Close-Grip Push-Up'], ['بايسبس بالدمبل', 'Dumbbell Alternate Curl'], ['ديدليفت روماني', 'Romanian Deadlift'],
    ['رفرفة جانبية', 'Side Lateral Raise'], ['العقلة', 'Weighted Pull Ups'], ['squat', 'Hack Squat'],
  ];
  for (const [q, name] of finds) assert.ok(findsMove(q, name), `${q} -> ${name}`);
  for (const [q, name] of [['سكوات', 'Bench Press'], ['سكوات بالدمبل', 'Barbell Squat'], ['أحمد', 'Hack Squat'], ['سكوات أحمد', 'Hack Squat'], ['!!', 'Hack Squat'], ['سلطة', 'Hack Squat']]) {
    assert.ok(!findsMove(q, name), `${q} -/-> ${name}`);
  }
  assert.ok(findsMove('', 'Hack Squat'));
});
