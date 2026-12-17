'use strict';
// VitalHive pure logic — no React Native imports, unit-tested with plain node.
// The health score here mirrors the server formula so the app can show an
// honest offline score; the server value wins whenever sync succeeds.

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, Number(n) || 0)); }
function round(n) { return Math.round(Number(n) || 0); }

function dateKey(d) {
  const x = d instanceof Date ? d : new Date(d || Date.now());
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return x.getFullYear() + '-' + m + '-' + day;
}
function addDays(key, n) {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
function lastNDays(n, todayKey) {
  const today = todayKey || dateKey(new Date());
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(addDays(today, -i));
  return out;
}

const DEFAULT_GOALS = { steps: 10000, waterMl: 2500, sleepMinutes: 480, activeMinutes: 30, calories: 2200 };

function healthScore(day, goals) {
  const g = Object.assign({}, DEFAULT_GOALS, goals || {});
  const d = day || {};
  const steps = clamp((d.steps || 0) / g.steps, 0, 1) * 30;
  const water = clamp((d.waterMl || 0) / g.waterMl, 0, 1) * 20;
  const sleep = clamp((d.sleepMinutes || 0) / g.sleepMinutes, 0, 1) * 20;
  const active = clamp((d.activeMinutes || 0) / g.activeMinutes, 0, 1) * 15;
  const mood = d.mood ? clamp(d.mood, 0, 5) / 5 * 10 : 0;
  const workoutMins = (d.workouts || []).reduce((s, w) => s + (w.minutes || 0), 0);
  const workout = clamp(workoutMins / 20, 0, 1) * 5;
  return round(clamp(steps + water + sleep + active + mood + workout, 0, 100));
}

function scoreLabel(score) {
  if (score >= 85) return 'Excellent';
  if (score >= 70) return 'Great';
  if (score >= 50) return 'Good';
  if (score >= 30) return 'Building up';
  return 'Just starting';
}

function hasActivity(day) {
  if (!day) return false;
  return (day.steps || 0) > 0 || (day.waterMl || 0) > 0 || (day.sleepMinutes || 0) > 0 ||
    (day.activeMinutes || 0) > 0 || (day.workouts || []).length > 0;
}

function streak(daysByKey, todayKey) {
  const today = todayKey || dateKey(new Date());
  let cursor = hasActivity(daysByKey[today]) ? today : addDays(today, -1);
  let count = 0;
  while (hasActivity(daysByKey[cursor])) { count++; cursor = addDays(cursor, -1); }
  return count;
}

function missions(day, goals) {
  const g = Object.assign({}, DEFAULT_GOALS, goals || {});
  const d = day || {};
  const workoutMins = (d.workouts || []).reduce((s, w) => s + (w.minutes || 0), 0);
  return [
    { id: 'steps', title: 'Reach ' + g.steps.toLocaleString() + ' steps', icon: 'footsteps', progress: d.steps || 0, target: g.steps, unit: 'steps', done: (d.steps || 0) >= g.steps },
    { id: 'water', title: 'Drink ' + (g.waterMl / 1000) + ' L water', icon: 'water', progress: d.waterMl || 0, target: g.waterMl, unit: 'ml', done: (d.waterMl || 0) >= g.waterMl },
    { id: 'active', title: g.activeMinutes + ' active minutes', icon: 'flame', progress: d.activeMinutes || 0, target: g.activeMinutes, unit: 'min', done: (d.activeMinutes || 0) >= g.activeMinutes },
    { id: 'workout', title: 'Complete a workout', icon: 'barbell', progress: workoutMins, target: 15, unit: 'min', done: workoutMins >= 15 },
    { id: 'sleep', title: 'Sleep ' + (g.sleepMinutes / 60) + ' hours', icon: 'moon', progress: d.sleepMinutes || 0, target: g.sleepMinutes, unit: 'min', done: (d.sleepMinutes || 0) >= g.sleepMinutes },
    { id: 'mood', title: 'Check in your mood', icon: 'happy', progress: d.mood ? 1 : 0, target: 1, unit: '', done: !!d.mood },
  ];
}

function badges(daysByKey, streakCount) {
  const days = Object.values(daysByKey || {});
  const totalSteps = days.reduce((s, d) => s + (d.steps || 0), 0);
  const workouts = days.reduce((s, d) => s + (d.workouts || []).length, 0);
  const waterDays = days.filter((d) => (d.waterMl || 0) >= 2000).length;
  return [
    { id: 'first-steps', title: 'First Steps', icon: 'footsteps', desc: 'Log your first activity', earned: days.some(hasActivity) },
    { id: 'streak-3', title: '3-Day Streak', icon: 'flame', desc: 'Active 3 days in a row', earned: streakCount >= 3 },
    { id: 'streak-7', title: '7-Day Streak', icon: 'trophy', desc: 'Active 7 days in a row', earned: streakCount >= 7 },
    { id: 'steps-50k', title: '50K Steps', icon: 'walk', desc: '50,000 total steps', earned: totalSteps >= 50000 },
    { id: 'hydrated', title: 'Hydration Hero', icon: 'water', desc: '2 L+ water on 3 days', earned: waterDays >= 3 },
    { id: 'workouts-5', title: 'Workout Regular', icon: 'barbell', desc: 'Complete 5 workouts', earned: workouts >= 5 },
  ];
}

// Local food catalogue (per 100 g). Estimates only — labelled as such in UI.
const FOODS = [
  { id: 'chicken-biryani', name: 'Chicken Biryani', urdu: 'چکن بریانی', kcal: 164, protein: 8.5, carbs: 22, fat: 4.6, servingGrams: 300 },
  { id: 'daal', name: 'Daal (lentils)', urdu: 'دال', kcal: 116, protein: 7.2, carbs: 16, fat: 2.4, servingGrams: 200 },
  { id: 'roti', name: 'Roti / Chapati', urdu: 'روٹی', kcal: 264, protein: 8.9, carbs: 48, fat: 3.4, servingGrams: 40 },
  { id: 'paratha', name: 'Paratha', urdu: 'پراٹھا', kcal: 330, protein: 6.5, carbs: 42, fat: 14, servingGrams: 80 },
  { id: 'nihari', name: 'Beef Nihari', urdu: 'نہاری', kcal: 178, protein: 14, carbs: 6, fat: 11, servingGrams: 250 },
  { id: 'haleem', name: 'Haleem', urdu: 'حلیم', kcal: 142, protein: 9.5, carbs: 15, fat: 4.8, servingGrams: 250 },
  { id: 'samosa', name: 'Samosa', urdu: 'سموسہ', kcal: 308, protein: 5.2, carbs: 32, fat: 17, servingGrams: 60 },
  { id: 'raita', name: 'Raita', urdu: 'رائتہ', kcal: 62, protein: 3.4, carbs: 5.1, fat: 3.0, servingGrams: 100 },
  { id: 'lassi-sweet', name: 'Sweet Lassi', urdu: 'میٹھی لسی', kcal: 92, protein: 3.1, carbs: 13, fat: 3.2, servingGrams: 250 },
  { id: 'chai-doodh-patti', name: 'Doodh Patti Chai', urdu: 'دودھ پتی', kcal: 58, protein: 2.2, carbs: 7.5, fat: 2.1, servingGrams: 200 },
  { id: 'grilled-chicken', name: 'Grilled Chicken', urdu: 'گرلڈ چکن', kcal: 165, protein: 31, carbs: 0, fat: 3.6, servingGrams: 150 },
  { id: 'boiled-egg', name: 'Boiled Egg', urdu: 'ابلا انڈا', kcal: 155, protein: 13, carbs: 1.1, fat: 11, servingGrams: 50 },
  { id: 'oats', name: 'Oats with Milk', urdu: 'اوٹس', kcal: 118, protein: 4.6, carbs: 17, fat: 3.4, servingGrams: 200 },
  { id: 'banana', name: 'Banana', urdu: 'کیلا', kcal: 89, protein: 1.1, carbs: 23, fat: 0.3, servingGrams: 118 },
  { id: 'apple', name: 'Apple', urdu: 'سیب', kcal: 52, protein: 0.3, carbs: 14, fat: 0.2, servingGrams: 182 },
  { id: 'mixed-salad', name: 'Mixed Salad', urdu: 'سلاد', kcal: 38, protein: 1.6, carbs: 6.2, fat: 0.6, servingGrams: 150 },
  { id: 'white-rice', name: 'White Rice (cooked)', urdu: 'چاول', kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, servingGrams: 200 },
  { id: 'dates', name: 'Dates (Khajoor)', urdu: 'کھجور', kcal: 282, protein: 2.5, carbs: 75, fat: 0.4, servingGrams: 40 },
];

function estimateFood(food, grams) {
  const g = clamp(grams, 0, 5000);
  const f = g / 100;
  return {
    grams: g,
    kcal: round((food.kcal || 0) * f),
    protein: Math.round((food.protein || 0) * f * 10) / 10,
    carbs: Math.round((food.carbs || 0) * f * 10) / 10,
    fat: Math.round((food.fat || 0) * f * 10) / 10,
  };
}

function searchFoods(q, catalogue) {
  const list = catalogue || FOODS;
  const s = String(q || '').trim().toLowerCase();
  if (!s) return list.slice();
  return list.filter((f) => f.name.toLowerCase().includes(s) || (f.urdu || '').includes(s));
}

function bmi(weightKg, heightCm) {
  if (!weightKg || !heightCm) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}
function waterGoalMl(weightKg) {
  if (!weightKg) return DEFAULT_GOALS.waterMl;
  return round(clamp(weightKg * 35, 1500, 4000) / 50) * 50;
}
function stepsToKm(steps, heightCm) {
  const strideM = heightCm ? heightCm * 0.00414 : 0.762;
  return Math.round((steps || 0) * strideM) / 1000;
}
function stepsToCalories(steps, weightKg) {
  const perStep = weightKg ? weightKg * 0.00057 : 0.04;
  return round((steps || 0) * perStep);
}

// Offline sync queue: items {key, type, payload, queuedAt}. Same key replaces.
function enqueue(queue, item) {
  const rest = (queue || []).filter((q) => q.key !== item.key);
  return rest.concat([Object.assign({ queuedAt: Date.now() }, item)]);
}
function dequeue(queue, key) {
  return (queue || []).filter((q) => q.key !== key);
}

// Merge a server day over the local day (server wins field by field when set).
function mergeDay(local, server) {
  const out = Object.assign({}, local || {});
  if (!server) return out;
  Object.keys(server).forEach((k) => {
    if (server[k] !== null && server[k] !== undefined) out[k] = server[k];
  });
  return out;
}

function morningPlan(day, goals, name) {
  const g = Object.assign({}, DEFAULT_GOALS, goals || {});
  const d = day || {};
  const items = [];
  if ((d.sleepMinutes || 0) > 0 && d.sleepMinutes < g.sleepMinutes - 60) {
    items.push('You slept ' + Math.floor(d.sleepMinutes / 60) + 'h ' + (d.sleepMinutes % 60) + 'm — keep today light and aim for an earlier night.');
  } else {
    items.push('Start with a glass of water and 5 minutes of stretching.');
  }
  items.push('Walk goal: ' + g.steps.toLocaleString() + ' steps. A 20-minute morning walk gets you a third of the way there.');
  items.push('Water goal: ' + (g.waterMl / 1000) + ' L. Keep a bottle where you can see it.');
  items.push('Add protein to breakfast — eggs, daal or Greek yogurt keep you full longer.');
  return { title: name ? 'Morning plan for ' + name : 'Your morning plan', items };
}

function eveningReview(day, goals) {
  const g = Object.assign({}, DEFAULT_GOALS, goals || {});
  const d = day || {};
  const score = healthScore(d, g);
  const wins = [];
  const tomorrow = [];
  if ((d.steps || 0) >= g.steps) wins.push('Step goal smashed: ' + (d.steps || 0).toLocaleString() + ' steps.');
  else tomorrow.push('Steps were ' + (d.steps || 0).toLocaleString() + ' of ' + g.steps.toLocaleString() + ' — try a short walk after dinner tomorrow.');
  if ((d.waterMl || 0) >= g.waterMl) wins.push('Fully hydrated today. Nice work.');
  else tomorrow.push('Water was ' + (d.waterMl || 0) + ' ml of ' + g.waterMl + ' ml — one extra glass with each meal closes the gap.');
  if ((d.workouts || []).length) wins.push('Workout done: ' + d.workouts.map((w) => w.type).join(', ') + '.');
  if (!wins.length) wins.push('You showed up and logged today — that is how streaks start.');
  return { score, wins, tomorrow };
}

function coachFallback(message, day, goals) {
  const m = String(message || '').toLowerCase();
  const d = day || {};
  const g = Object.assign({}, DEFAULT_GOALS, goals || {});
  let reply;
  if (/water|hydrat|pani/.test(m)) {
    reply = 'You are at ' + (d.waterMl || 0) + ' ml of your ' + g.waterMl + ' ml goal. A glass now, one with each meal, and one before bed usually gets you there. Small sips through the day beat chugging once.';
  } else if (/sleep|tired|neend/.test(m)) {
    reply = 'For better sleep: dim lights an hour before bed, keep the room cool, and put the phone away 30 minutes before. Your goal is ' + (g.sleepMinutes / 60) + ' hours — consistency matters more than one long night.';
  } else if (/biryani|food|eat|calorie|diet|khana/.test(m)) {
    reply = 'A 300 g plate of chicken biryani is roughly 490 kcal. Enjoy it — balance the day with raita or salad, a lighter dinner, and a 15-minute walk after. Log it in Food & Water and I will keep the estimate honest.';
  } else if (/weight|lose|fat/.test(m)) {
    reply = 'Sustainable weight change comes from a small daily deficit you can keep: protein at each meal, ' + g.steps.toLocaleString() + ' steps, and sleep. Track your weight in Progress a few times a week — trends matter, single days do not.';
  } else if (/workout|exercise|gym|walk|run/.test(m)) {
    reply = 'You have ' + (d.steps || 0).toLocaleString() + ' steps so far. A brisk 20-minute walk adds about 2,000 steps and lifts your score. Or open Workouts for a guided home session — no equipment needed.';
  } else if (/motivat|lazy|give up|streak/.test(m)) {
    reply = 'Motivation follows action, not the other way round. Pick the smallest mission on your Today screen and finish just that. One small win usually pulls the next one along.';
  } else if (/hello|hi|salam|assalam/.test(m)) {
    reply = 'Wa alaikum assalam! Your health score today is ' + healthScore(d, g) + '. Ask me about water, sleep, food, workouts or weight — or tap a suggestion below.';
  } else {
    reply = 'Here is where you stand: ' + (d.steps || 0).toLocaleString() + ' steps, ' + (d.waterMl || 0) + ' ml water, score ' + healthScore(d, g) + '. Ask me about water, sleep, food, workouts or weight for specific advice.';
  }
  return {
    reply: reply + '\n\n(VitalHive gives general wellness guidance, not medical advice.)',
    suggestions: ['How much water should I drink?', 'Help me sleep better', 'Is biryani okay today?', 'Motivate me'],
    offline: true,
  };
}

const STRINGS = {
  en: {
    today: 'Today', activity: 'Activity', food: 'Food', profile: 'Profile', coach: 'AI Coach',
    healthScore: 'Health Score', morningPlan: 'AI Morning Plan', steps: 'Steps', water: 'Water',
    sleep: 'Sleep', mood: 'Mood', weight: 'Weight', workouts: 'Workouts', progress: 'Progress',
    goodMorning: 'Good morning', goodAfternoon: 'Good afternoon', goodEvening: 'Good evening',
    missions: "Today's missions", streak: 'day streak', logWater: 'Log water', addGlass: '+ 250 ml glass',
    signIn: 'Sign in', createAccount: 'Create account', email: 'Email', password: 'Password', name: 'Full name',
    welcome: 'Welcome to VitalHive', tagline: 'Your daily health companion',
    offlineQueued: 'Saved on this phone — will sync when you are back online.',
    dbPending: 'Database connection pending — your data is saved on this phone and will sync once the connection is live.',
    disclaimer: 'VitalHive provides general wellness guidance, not medical advice or diagnosis. Talk to a doctor about medical concerns.',
    medicines: 'Medicine reminders', language: 'Language', settings: 'Settings',
  },
  ur: {
    today: 'آج', activity: 'سرگرمی', food: 'کھانا', profile: 'پروفائل', coach: 'AI کوچ',
    healthScore: 'صحت کا اسکور', morningPlan: 'صبح کا AI منصوبہ', steps: 'قدم', water: 'پانی',
    sleep: 'نیند', mood: 'موڈ', weight: 'وزن', workouts: 'ورزش', progress: 'پیشرفت',
    goodMorning: 'صبح بخیر', goodAfternoon: 'دوپہر بخیر', goodEvening: 'شام بخیر',
    missions: 'آج کے مشن', streak: 'دن کا سلسلہ', logWater: 'پانی درج کریں', addGlass: '+ 250 ملی لیٹر گلاس',
    signIn: 'سائن ان کریں', createAccount: 'اکاؤنٹ بنائیں', email: 'ای میل', password: 'پاس ورڈ', name: 'پورا نام',
    welcome: 'VitalHive میں خوش آمدید', tagline: 'آپ کا روزانہ صحت کا ساتھی',
    offlineQueued: 'اس فون پر محفوظ ہے — آن لائن ہونے پر ہم آہنگ ہو جائے گا۔',
    dbPending: 'ڈیٹا بیس کنکشن زیر التوا ہے — آپ کا ڈیٹا اس فون پر محفوظ ہے اور کنکشن لائیو ہوتے ہی ہم آہنگ ہو جائے گا۔',
    disclaimer: 'VitalHive عمومی صحت کی رہنمائی دیتا ہے، طبی مشورہ یا تشخیص نہیں۔ طبی مسائل کے لیے ڈاکٹر سے رجوع کریں۔',
    medicines: 'دوا کی یاد دہانیاں', language: 'زبان', settings: 'ترتیبات',
  },
};
function t(lang, key) {
  const table = STRINGS[lang] || STRINGS.en;
  return table[key] || STRINGS.en[key] || key;
}

module.exports = {
  clamp, round, dateKey, addDays, lastNDays, DEFAULT_GOALS, healthScore, scoreLabel,
  hasActivity, streak, missions, badges, FOODS, estimateFood, searchFoods, bmi,
  waterGoalMl, stepsToKm, stepsToCalories, enqueue, dequeue, mergeDay,
  morningPlan, eveningReview, coachFallback, STRINGS, t,
};
