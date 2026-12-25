// Exercise names typed in Arabic, read in English (docs/ARABIC.md). The
// safety limits, holds and per-side rules look for English words in a name,
// so "سكوات بالقفز" has to count as a jump and a squat too. Only the reading
// changes: the name the person typed is what is saved and shown. Works in
// both app languages. Pure; arabicMoves.test.js.
import { fold, matchesSearch } from './searchKey.js';

// Whole words, after the/with/and/for ("بال", "ال", "و", "لل") are allowed
// for. Written as people type them; fold() makes أ إ ا and ة ه one letter.
// A third part is what search looks for, when it is not the same words
// (`a|b` = either).
const WORDS = [
  // Before the row: the rules look for "bent over ... row" in that order.
  ['منحني|منحنيا|انحناء|بنت اوفر', 'bent over'],
  ['قفز|القافز|قفزات|قفزه|نط|نطه|نطات|وثب|وثبه|جمب|جامب|جمبنج|جامبنج|بيربي|بربي|بوربي|بيربيز|بلايومتركس|سكيتر|ركل الارداف', 'jump', 'jump|hop|burpee'],
  ['سكوات|سكوت|اسكوات|سكواد|قرفصاء|القرفصاء', 'squat'],
  ['جوبلت|غوبلت', 'goblet'],
  ['لانجز|لانجس|لانج|لنجز|طعن|طعنات|اندفاع', 'lunge'],
  ['سبليت|اسبليت|بلغاري', 'split squat'],
  ['صعود الدرج|صعود الدرجه|صعود الصندوق|صعود|ستيب|ستب', 'step up'],
  ['ديدليفت|ديدلفت|ديد ليفت|دد ليفت|الرفعه الميته|رفعه ميته', 'deadlift'],
  ['روماني|رومانيه|رومانيان', 'romanian'],
  ['جود مورنينج|جود مورننج|صباح الخير', 'good morning'],
  ['هيب ثرست|هب ثرست|دفع الورك|دفع الحوض', 'hip thrust'],
  ['جلوت بريدج|بريدج|جسر|الجسر|رفع الارداف|رفع الحوض', 'bridge'],
  ['بنش|بينش|بنش برس|ضغط الصدر', 'bench press'],
  ['ضغط الارض|فلور برس', 'floor press'],
  ['تمرين الضغط|ضغط|بوش اب|بوشب|بوش ابس|ضغطات', 'push up press', 'push up|press'],
  ['ضغط الكتف|ضغط الاكتاف|ضغط كتف|ضغط اكتاف|ضغط فوق الراس|اوفرهيد|فوق الراس|خلف الراس', 'shoulder press overhead press', 'shoulder press|overhead press|overhead'],
  ['ميليتري|ميلتري|عسكري', 'military press'],
  ['ارنولد', 'arnold press'],
  ['عقله|بول اب|بولب|شد العقله|تشين اب', 'pull up hanging', 'pull up|chin up'],
  ['معلق|معلقا|تعلق|التعلق|هانجنج', 'hanging'],
  ['مقلوب|معكوس بالبار|تجديف معكوس|تجديف مقلوب', 'inverted'],
  ['ديبس|ديبز|دبس|دبز|متوازي|المتوازي|غطس', 'dips'],
  ['بلانك|بلانش|لوح الخشب', 'plank'],
  ['جانبي|جانبيه|على الجنب|علي الجنب', 'side', 'side|lateral'],
  ['الدب', 'bear'],
  ['كرانش|كرنش|كرانشز|طحن|طحن البطن', 'crunch'],
  ['سيت اب|سيتب|الجلوس من الرقود', 'sit up'],
  ['مستلقي|مستلقيا|استلقاء|الاستلقاء|نائم|نايم|نائما|على الظهر|علي الظهر|انبطاح|منبطح|منبطحا|على البطن|علي البطن', 'lying'],
  ['هولو', 'hollow hold'],
  ['ديد بج|ديدبج|الخنفساء', 'dead bug'],
  ['سوبرمان', 'superman'],
  ['تسلق الجبل|متسلق الجبل|متسلق الجبال|ماونتن كلايمبر|ماونتن', 'mountain climber'],
  ['روسي|لف روسي|راشن تويست|تويست', 'russian twist'],
  ['عجله البطن|رول اوت', 'ab roll'],
  ['رفع الارجل|رفع الرجل|رفع الساقين', 'leg lift', 'leg raise|leg lift'],
  ['ليج رايز', 'leg lift hanging', 'leg raise'],
  ['بول اوفر|بولوفر|بل اوفر', 'pullover'],
  ['سكل|سكل كراشر|سكال', 'skull'],
  ['فرنسي|فرينش برس', 'french press'],
  ['مائل لاسفل|مايل لاسفل|ديكلاين', 'decline'],
  ['مائل|مايل|مائل لاعلي|انكلاين', 'incline'],
  ['مد الظهر|هايبر|هايبر اكستنشن|هيبر اكستنشن|اكستنشن الظهر|قطنيه', 'hyperextension back extension', 'hyperextension|back extension'],
  ['بايك|وقوف على اليدين|وقوف علي اليدين|الوقوف على اليدين|الوقوف علي اليدين|هاندستاند', 'handstand pike', 'handstand|pike'],
  ['تجديف|تجذيف|رو|رووينج|منشار', 'row'],
  ['سحب للذقن|ابرايت رو', 'upright row'],
  ['بار|باربل|بربل|البار', 'barbell'],
  ['دمبل|دامبل|دنبل|دمبلز|دمبلين', 'dumbbell'],
  ['كيتل بيل|كتل بيل|كيتلبل|كيتل بل', 'kettlebell'],
  ['كابل|كيبل|كابلات', 'cable'],
  ['جهاز|ماكينه|مكنه|اله', 'machine'],
  ['سميث', 'smith'],
  ['ارجحه|سوينج', 'swing'],
  ['كلين|كلين اند جيرك|نتر', 'clean jerk', 'clean|jerk'],
  ['سناتش|خطف', 'snatch'],
  ['ثرستر', 'thruster'],
  ['سومو', 'sumo'],
  ['ليج برس|ضغط الارجل|ضغط الرجل', 'leg press'],
  ['ليج اكستنشن|مد الارجل|مد الرجل|رفرفه ارجل|رفرفه رجل', 'leg extension'],
  ['ثني الارجل|ثني الرجل|ليج كيرل', 'leg curl'],
  ['نورديك', 'nordic'],
  ['وول سيت|جلوس الحائط|الجلوس على الحائط|الجلوس علي الحائط', 'wall sit'],
  ['بيستول|مسدس', 'pistol'],
  ['سيسي', 'sissy'],
  ['فتح الورك|ابدكشن|فتح الرجل|فتح الارجل|خارجيه', 'abduction', 'abduct'],
  ['ضم الورك|ادكشن|ضم الرجل|ضم الارجل|داخليه', 'adduction', 'adduct'],
  ['كوبنهاجن', 'copenhagen'],
  ['سمانه|السمانات|سمانات|بطه|كالف', 'calf raise'],
  ['جري|جرى|الركض|ركض|هروله|سبرنت|تريدميل|مشايه|عدو', 'run', 'run|jog|treadmill|sprint'],
  ['سلم|سلالم|درج', 'stair'],
  ['دراجه|عجله ثابته|بسكلته|بايسكل', 'bike', 'bike|bicycling'],
  ['اليبتيكال', 'elliptical'],
  ['فارمر|مشيه المزارع|حمل الدمبل', 'farmer carry', 'farmer|carry'],
  ['زلاجه|سليد', 'sled'],
  ['بايسبس|بايسيبس|باي|كيرل', 'biceps curl', 'curl|biceps'],
  ['هامر|شاكوش|مطرقه', 'hammer'],
  ['ترايسبس|ترايسيبس|تراي', 'triceps extension', 'triceps'],
  ['بوش داون|لاسفل', 'pushdown'],
  ['كيك باك', 'kickback'],
  ['رسغ|معصم|ساعد|سواعد', 'wrist'],
  ['ضيق|الماسه', 'close grip'],
  ['رفرفه جانبيه|جانبي للكتف|لاترال رايز', 'lateral raise'],
  ['رفرفه اماميه|فرونت رايز|رفع امامي', 'front raise'],
  ['تفتيح|فلاي|فراشه|الفراشه', 'fly', 'fly|flye|butterfly'],
  ['واقف|واقفا|وقوفا', 'standing'],
  ['جالس|جالسا', 'seated'],
  ['خلفي|خلفيه', 'rear', 'rear|back'],
  ['بالوف', 'pallof'],
  ['حطاب|الفاس', 'woodchop'],
  ['ثبات|الثبات|هولد', 'hold'],
  ['برجل واحده|رجل واحده', 'one leg', 'single leg|one leg'],
  ['بذراع واحده|ذراع واحده|بيد واحده', 'one arm', 'one arm|single arm'],
  ['لكل جانب|كل جانب|لكل رجل|لكل ذراع', 'each side'],
  // The other spellings and Egyptian gym words for the same moves.
  ['حبل|تنطيط|بينط|جامبينج|جمبينج|جمبس|جامبس|بيربيس|بيرپي|بربيز|بلايو|بليومترك|بليومتركس|بلايومتريكس|حجل|هاي نيز|تصفيق|متفجر|انفجاري|التزلج', 'jump', 'jump'],
  ['سكواتس|اسكواتس|سكوتس|سكواط|قرفصه', 'squat'],
  ['بلغاريه|بلجاري|بلجاريه|بولجاريان|بلجاريان', 'split squat'],
  ['لانجيز|لونجز|لونج|لنجس|لنج|لنجات|طعنه|طعنات', 'lunge'],
  ['طلوع الصندوق|طلوع البوكس|طلوع الدرج|طلوع السلم|ستيبس', 'step up'],
  ['ليج بريس|ليق برس|لج برس|دفع الارجل|دفع الرجل|مكبس الارجل|مكبس|ضغط رجل|ضغط رجلين|ضغط ارجل', 'leg press'],
  ['ليج اكستينشن|ليج اكستنشون|رفرفه رجلين|رفرفه الارجل|رفرفه الرجل|رفرفه امامي رجل|رفرفه رجل امامي|مد الركبه|فخذ امامي|فخذ اماميه|الفخذ الاماميه', 'leg extension'],
  ['عالحيطه|على الحيطه|علي الحيطه', 'wall sit'],
  ['ددليفت|ديد لفت|دديلفت|ديدليفتس|ديدلفتس|ديدلافت|ديد ليفتس', 'deadlift'],
  ['جود مورنينغ|قود مورنينق|قود مورنينج', 'good morning'],
  ['هيب ثراست|هيب تراست|هيب ترست|هيب سرست|هيب ثرصت|هيب ثرستس|هب ثراست|هب ترست', 'hip thrust'],
  ['كوبري|رفع المؤخره|رفع المقعده|بريدجز', 'bridge'],
  ['ابداكشن|ابداكتور|ابدكتور|جهاز الفتح', 'abduction'],
  ['اداكتور|اداكشن|ادكتور|ضامه|جهاز الضم', 'adduction'],
  ['ضغط ضيق|بنج برس|بنشات|بينش برس|ضغط صدر|صدر مستوي|برس صدر', 'bench press'],
  ['بارالل|باراليل|ديب', 'dips'],
  ['دراجون فلاج|بول ابس|بولابس|شن اب|تشن اب|عقل', 'pull up hanging'],
  ['شولدر برس|شولدربرس|اوفر هيد|برس كتف|كتف بالبار|ضغط بالدمبل للكتف|ضغط علوي', 'shoulder press overhead press'],
  ['ميليتاري|مليتري', 'military press'],
  ['بوش برس', 'push press'],
  ['رفرفه|لاتيرال|رفع جانبي', 'lateral raise'],
  ['للذقن|للدقن', 'upright row'],
  ['نطر|نفضه|رفع اثقال|هانج كلين', 'clean jerk'],
  ['مرجحه|سوينغ', 'swing'],
  ['كرنشات|كرانشات|كرنشز|بطن علوي|تمرين المعده|في اب|جاك نايف', 'crunch'],
  ['جلوس من النوم|سيت ابس|ست اب|سيت ابز', 'sit up'],
  ['بلانكات|بلانكس', 'plank'],
  ['رفع رجلين|رفع الرجلين|رفرفه الرجلين|فلاتر كيك|مقص|مقصات', 'leg lift'],
  ['ماونتين|متسلق', 'mountain climber'],
  ['سوبر مان', 'superman'],
  ['هيبراكستنشن|هايبراكستنشن|باك اكستنشن|تمرين القطن', 'hyperextension back extension'],
  ['هاند ستاند|وقوف على الايد|وقوف علي الايد|وقفه اليدين', 'handstand pike'],
  ['تي بار|تي بار رو', 't-bar row bent over row'],
  ['بينت اوفر|بندلاي|بار رو', 'bent over row pendlay'],
  ['راك بول', 'rack pull'],
  ['رينجيد', 'renegade'],
  ['بيسبس|كيرلز|بريتشر|ارتكاز|كونسنتريشن', 'biceps curl'],
  ['سكول كراشر|سكال كراشر|فرينش بريس', 'skull'],
  ['كيكباك', 'kickback'],
  ['فارمرز', 'farmer carry'],
  ['بطات|كاف ريز|كاف رايز', 'calf raise'],
  ['رننج|رانينج|سبرينت|جوجينج|تريد ميل|ترد ميل|سير كهربائي|اجري|على السير|علي السير', 'run'],
  ['ديد باج|ديد بق', 'dead bug'],
  ['ثراستر|ثراسترز|ثرسترز', 'thruster'],
  ['مسل اب|ماسل اب', 'muscle up'],
  ['تركش جيت اب|النهوض التركي', 'turkish get up'],
  ['بنت اوفر بالبار|بنت اوفر بار|سحب بار منحني|سحب بالبار منحني', 'bent over barbell row'],
];

const START = '(?:^|[^\\p{L}\\p{N}])(?:[وفبكل]?ال|لل|[وبلف])?';
const END = '(?![\\p{L}\\p{N}])';
const PATTERNS = WORDS.map(([arabic, english, find = english]) => ({
  size: Math.max(...arabic.split('|').map((w) => w.length)),
  re: new RegExp(`${START}(?:${fold(arabic)})${END}`, 'u'), english, find: find.split('|'),
}));
// Longest first, so "رفرفة جانبية" is a lateral raise before a "side".
const SEARCH = [...PATTERNS].sort((a, b) => b.size - a.size);
const ARABIC = /\p{Script=Arabic}/u;
const read = new Map();

/** A name as the English rules can read it: an Arabic name gets the English
 * words for what it says added after it. Any other name comes back as is. */
export function inEnglish(name) {
  if (typeof name !== 'string' || !ARABIC.test(name)) return name;
  let out = read.get(name);
  if (out === undefined) {
    const text = fold(name).replace(/[-_]+/g, ' ');
    out = [name, ...PATTERNS.filter((p) => p.re.test(text)).map((p) => p.english)].join(' ');
    if (read.size > 500) read.clear();
    read.set(name, out);
  }
  return out;
}

/** Does a move's search text match what was typed? As matchesSearch, and a
 * query in Arabic also finds the moves that only have an English name:
 * "سكوات بالبار" finds "Barbell Squat". */
export function findsMove(query, text) {
  if (matchesSearch(query, text)) return true;
  if (!ARABIC.test(query || '')) return false;
  const typed = fold(query);
  let left = typed;
  for (const p of SEARCH) {
    if (p.re.test(left) && p.find.some((words) => matchesSearch(words, text))) left = left.replace(p.re, ' ');
  }
  return left !== typed && matchesSearch(left, text);
}
