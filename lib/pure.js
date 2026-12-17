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

// ---- AI Food Scan + Meal Journal (pure helpers) ----
// Server contract: POST /api/food-scan, GET/PATCH/DELETE /api/meals[/id].
// Everything here parses defensively: the older scan shape
// ({scan:{name,calories,protein,carbs,fat,portion}}) and an items/totalKcal-only
// shape must still render instead of crashing the Food screen.

const PORTION_MULTIPLIERS = [0.5, 1, 1.5, 2];
// Rough daily reference values, only used to size macro bars.
const MACRO_DAILY_REF = { protein: 100, carbs: 275, fat: 78, fiber: 30, sugar: 50, sodiumMg: 2300 };

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : (fallback || 0);
}
function str(v) { return typeof v === 'string' ? v.trim() : ''; }
function strList(v) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => str(typeof x === 'string' ? x : (x && (x.text || x.label || x.name)))).filter(Boolean);
}
function round1(n) { return Math.round(num(n) * 10) / 10; }

function normalizeTotals(raw, items, legacyKcal) {
  const t = raw && typeof raw === 'object' ? raw : {};
  const fromItems = (key) => (items || []).reduce((s, i) => s + num(i[key]), 0);
  const pick = (key, altKeys) => {
    if (t[key] != null) return num(t[key]);
    for (const alt of altKeys || []) if (t[alt] != null) return num(t[alt]);
    return fromItems(key);
  };
  const totals = {
    kcal: round(pick('kcal', ['calories', 'totalKcal'])),
    protein: round1(pick('protein')),
    carbs: round1(pick('carbs', ['carbohydrates'])),
    fat: round1(pick('fat')),
    fiber: round1(pick('fiber', ['fibre'])),
    sugar: round1(pick('sugar', ['sugars'])),
    sodiumMg: round(pick('sodiumMg', ['sodium'])),
    waterMl: round(pick('waterMl', ['water'])),
  };
  if (!totals.kcal && legacyKcal) totals.kcal = round(legacyKcal);
  return totals;
}

function normalizeScanItem(raw) {
  const i = raw && typeof raw === 'object' ? raw : {};
  const confidence = i.confidence == null ? null
    : clamp(num(i.confidence) <= 1 ? num(i.confidence) * 100 : num(i.confidence), 0, 100);
  return {
    name: str(i.name) || 'Food item',
    portionGrams: i.portionGrams != null ? round(i.portionGrams)
      : (i.grams != null ? round(i.grams) : null),
    kcal: round(i.kcal != null ? i.kcal : i.calories),
    protein: round1(i.protein), carbs: round1(i.carbs), fat: round1(i.fat),
    fiber: round1(i.fiber), sugar: round1(i.sugar),
    sodiumMg: round(i.sodiumMg != null ? i.sodiumMg : i.sodium),
    confidence: confidence == null ? null : round(confidence),
  };
}

// Fallback burn equivalents (very rough: ~4 kcal/min walking, ~10 running,
// ~7 cycling) — only when the server did not send its own. Always an estimate.
function burnEquivalents(kcal) {
  const k = Math.max(0, num(kcal));
  return {
    walkingMinutes: round(k / 4),
    runningMinutes: round(k / 10),
    cyclingMinutes: round(k / 7),
  };
}

function normalizeFoodScan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Unwrap common envelopes: {scan:{...}}, {meal:{ai:{...}}}, {ai:{...}}.
  let s = raw;
  if (s.scan && typeof s.scan === 'object') s = Object.assign({}, s, s.scan);
  if (s.meal && typeof s.meal === 'object' && s.meal.ai) s = Object.assign({}, s, s.meal, s.meal.ai);
  else if (s.ai && typeof s.ai === 'object' && !s.mealName && !s.items) s = Object.assign({}, s, s.ai);

  const items = Array.isArray(s.items) ? s.items.map(normalizeScanItem) : [];
  const legacyKcal = s.totalKcal != null ? s.totalKcal : s.calories;
  const totals = normalizeTotals(s.totals, items, legacyKcal);
  // Legacy single-dish shape has macros at top level and no items/totals.
  if (!items.length && !s.totals && (s.protein != null || s.carbs != null || s.fat != null)) {
    totals.protein = round1(s.protein); totals.carbs = round1(s.carbs); totals.fat = round1(s.fat);
    totals.fiber = round1(s.fiber); totals.sugar = round1(s.sugar);
    totals.sodiumMg = round(s.sodiumMg != null ? s.sodiumMg : s.sodium);
  }
  const mealName = str(s.mealName) || str(s.name) ||
    (items.length ? items.map((i) => i.name).join(', ') : '');
  if (!mealName && !totals.kcal && !items.length) return null;

  const digestion = s.digestion && typeof s.digestion === 'object' ? {
    estimatedTime: str(s.digestion.estimatedTime) || str(s.digestion.time),
    heaviness: str(s.digestion.heaviness),
    notes: str(s.digestion.notes),
    tips: strList(s.digestion.tips),
  } : null;
  const burnRaw = s.burnEquivalents && typeof s.burnEquivalents === 'object' ? s.burnEquivalents : null;
  const burn = burnRaw ? {
    walkingMinutes: round(burnRaw.walkingMinutes),
    runningMinutes: round(burnRaw.runningMinutes),
    cyclingMinutes: round(burnRaw.cyclingMinutes),
  } : burnEquivalents(totals.kcal);
  const dailyRaw = s.dailyContext && typeof s.dailyContext === 'object' ? s.dailyContext : {};
  const dailyGoalKcal = round(dailyRaw.dailyGoalKcal) || DEFAULT_GOALS.calories;
  const percentOfDailyGoal = dailyRaw.percentOfDailyGoal != null
    ? round(dailyRaw.percentOfDailyGoal)
    : (dailyGoalKcal > 0 ? round((totals.kcal / dailyGoalKcal) * 100) : 0);

  return {
    mealName: mealName || 'Your meal',
    aiDescription: str(s.aiDescription) || str(s.description),
    userDescription: str(s.userDescription),
    items,
    totals,
    totalKcal: totals.kcal,
    healthScore: s.healthScore == null ? null : round(clamp(s.healthScore, 0, 100)),
    healthVerdict: str(s.healthVerdict) || str(s.verdict),
    digestion: digestion && (digestion.estimatedTime || digestion.heaviness || digestion.notes || digestion.tips.length)
      ? digestion : null,
    burnEquivalents: burn,
    dailyContext: { percentOfDailyGoal, dailyGoalKcal },
    positives: strList(s.positives),
    watchOuts: strList(s.watchOuts),
    healthierSwap: str(s.healthierSwap),
    nextMealSuggestion: str(s.nextMealSuggestion),
    estimate: s.estimate !== false,
    source: str(s.source) || null,
    savedMealId: s.savedMealId != null ? s.savedMealId : (s.mealId != null ? s.mealId : null),
    portionMultiplier: PORTION_MULTIPLIERS.includes(num(s.portionMultiplier)) ? num(s.portionMultiplier) : 1,
  };
}

// Rescale totals for a portion multiplier (0.5 / 1 / 1.5 / 2). Pure: the
// caller PATCHes the saved meal; display always derives from the base totals
// so repeated switching never compounds rounding.
function scaleTotals(totals, multiplier) {
  const m = PORTION_MULTIPLIERS.includes(num(multiplier)) ? num(multiplier) : 1;
  const t = totals || {};
  return {
    kcal: round(num(t.kcal) * m),
    protein: round1(num(t.protein) * m),
    carbs: round1(num(t.carbs) * m),
    fat: round1(num(t.fat) * m),
    fiber: round1(num(t.fiber) * m),
    sugar: round1(num(t.sugar) * m),
    sodiumMg: round(num(t.sodiumMg) * m),
    waterMl: round(num(t.waterMl) * m),
  };
}
function scaleBurn(burn, multiplier) {
  const m = PORTION_MULTIPLIERS.includes(num(multiplier)) ? num(multiplier) : 1;
  const b = burn || {};
  return {
    walkingMinutes: round(num(b.walkingMinutes) * m),
    runningMinutes: round(num(b.runningMinutes) * m),
    cyclingMinutes: round(num(b.cyclingMinutes) * m),
  };
}

function formatMacro(value, unit) {
  const v = num(value);
  const shown = unit === 'mg' || unit === 'ml' || Number.isInteger(v) ? String(round(v)) : String(round1(v));
  return shown + (unit ? ' ' + unit : '');
}
function macroBarFraction(key, value) {
  const ref = MACRO_DAILY_REF[key];
  if (!ref) return 0;
  return clamp(num(value) / ref, 0, 1);
}
function healthBand(score) {
  if (score == null) return 'unknown';
  if (score >= 75) return 'great';
  if (score >= 55) return 'good';
  if (score >= 35) return 'okay';
  return 'heavy';
}

function normalizeMealSummary(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  return {
    id: m.id != null ? m.id : null,
    thumbDataUrl: str(m.thumbDataUrl) || str(m.imageDataUrl) || null,
    mealName: str(m.mealName) || str(m.name) || 'Meal',
    description: str(m.description),
    kcal: round(m.kcal != null ? m.kcal : m.totalKcal),
    healthScore: m.healthScore == null ? null : round(clamp(m.healthScore, 0, 100)),
    createdAt: m.createdAt || null,
  };
}
function normalizeMealsList(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const meals = (Array.isArray(r.meals) ? r.meals : []).map(normalizeMealSummary)
    .filter((m) => m.id != null);
  return {
    total: r.total != null ? round(r.total) : meals.length,
    todayCount: r.todayCount != null ? round(r.todayCount) : 0,
    todayKcal: round(r.todayKcal),
    meals,
  };
}
// GET /api/meals/[id]: accept {meal:{...}} or flat fields; ai may be the full
// scan object or absent (then fall back to kcal/healthScore at top level).
function normalizeMealDetail(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw.meal && typeof raw.meal === 'object' ? raw.meal : raw;
  const ai = normalizeFoodScan(m.ai && typeof m.ai === 'object' ? m.ai : m);
  return {
    id: m.id != null ? m.id : null,
    imageDataUrl: str(m.imageDataUrl) || str(m.thumbDataUrl) || null,
    description: str(m.description) || (ai ? ai.userDescription : ''),
    ai,
    totalKcal: round(m.totalKcal != null ? m.totalKcal : (ai ? ai.totals.kcal : m.kcal)),
    healthScore: m.healthScore != null ? round(clamp(m.healthScore, 0, 100))
      : (ai ? ai.healthScore : null),
    createdAt: m.createdAt || null,
  };
}

// Tiny "{n} meals" style formatter for translated strings.
function fmt(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (whole, key) =>
    vars && vars[key] != null ? String(vars[key]) : whole);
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
    aiFoodScan: 'AI Food Scan', foodScanSubtitle: 'Snap your plate — AI estimates nutrition, digestion and healthier swaps',
    capturePhoto: 'Capture photo', uploadPhoto: 'Upload photo',
    describeOptional: 'Describe it (optional) — or let AI detect',
    describePlaceholder: 'e.g. chicken biryani with raita, less oil',
    scanMeal: 'Scan meal', scanning: 'AI is analysing your plate…', scanningSub: 'Detecting dishes, portions and nutrition',
    scanAgain: 'Scan another meal', retry: 'Retry',
    scanSignIn: 'Sign in for AI scan',
    scanSignInBody: 'AI food scanning and your meal journal need your VitalHive account so the server can run and save them securely. Manual logging below still works offline.',
    photoPermission: 'Photo permission',
    photoPermissionBody: 'Allow photo access to scan a food photo. You can still log food manually below.',
    scanFailed: 'Scan could not finish. Nothing was saved — check your connection and try again.',
    scanPrivacy: 'Your photo and description are sent to Google Gemini for analysis; free-tier prompts may be used to improve Google\'s products.',
    estimateDisclaimer: 'AI estimate only — portions and nutrition can vary. Not medical advice.',
    savedToJournal: 'Saved to your meal journal', notSavedYet: 'Not saved to journal',
    portion: 'Portion', portionHalf: 'Half', portionRegular: 'Regular', portionLarge: 'Large', portionDouble: 'Double',
    portionSaveFailed: 'Portion could not be saved — showing the previous portion.',
    protein: 'Protein', carbs: 'Carbs', fat: 'Fat', fiber: 'Fiber', sugar: 'Sugar', sodium: 'Sodium',
    mealHealthScore: 'Meal health score', ofDailyGoal: '{percent}% of your {goal} kcal daily goal',
    digestion: 'Digestion', digestionTime: 'Estimated digestion', heaviness: 'Heaviness',
    burnItOff: 'Burn it off', walking: 'Walking', running: 'Running', cycling: 'Cycling', minutesShort: 'min',
    positives: 'Good things', watchOuts: 'Watch out', healthierSwap: 'Healthier swap',
    nextMeal: 'Next meal idea', detectedItems: 'Detected items', sure: '{percent}% sure',
    mealJournal: 'Meal journal', journalToday: 'Today: {count} meals · ~{kcal} kcal',
    journalEmpty: 'No saved meals yet. Scan your first plate above and it will appear here with its photo.',
    journalFailed: 'Meal journal could not load. Check your connection and retry.',
    journalSignIn: 'Sign in to see your saved meals with photos and AI analysis.',
    loadMore: 'Load more meals', mealDetail: 'Meal detail', close: 'Close',
    editDescription: 'Edit description', saveDescription: 'Save description',
    descriptionSaved: 'Description saved', descriptionSaveFailed: 'Description could not be saved. Try again.',
    deleteMeal: 'Delete meal', deleteMealTitle: 'Delete this meal?',
    deleteMealBody: 'This removes the photo and its AI analysis from your journal. This cannot be undone.',
    cancel: 'Cancel', delete: 'Delete', mealDeleted: 'Meal deleted',
    deleteFailed: 'Meal could not be deleted. Try again.',
    detailFailed: 'This meal could not load. Check your connection and retry.',
    logMeal: 'Log a meal', searchFoods: 'Search biryani, daal, roti…',
    balancePlate: 'Balance the plate', balancePlateSub: 'Half vegetables, quarter protein, quarter roti or rice',
    tip: 'TIP', aiEstimateBadge: 'AI ESTIMATE', yourPhotoBadge: 'YOUR PHOTO', aiScanBadge: 'AI SCAN',
    aiScanningBadge: 'AI SCANNING…',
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
    aiFoodScan: 'AI کھانا اسکین', foodScanSubtitle: 'اپنی پلیٹ کی تصویر لیں — AI غذائیت، ہاضمہ اور صحت مند متبادل کا اندازہ لگائے گا',
    capturePhoto: 'تصویر لیں', uploadPhoto: 'تصویر اپ لوڈ کریں',
    describeOptional: 'تفصیل لکھیں (اختیاری) — یا AI کو پہچاننے دیں',
    describePlaceholder: 'مثلاً چکن بریانی رائتے کے ساتھ، کم تیل',
    scanMeal: 'کھانا اسکین کریں', scanning: 'AI آپ کی پلیٹ کا جائزہ لے رہا ہے…', scanningSub: 'کھانے، مقدار اور غذائیت کی پہچان جاری ہے',
    scanAgain: 'ایک اور کھانا اسکین کریں', retry: 'دوبارہ کوشش کریں',
    scanSignIn: 'AI اسکین کے لیے سائن ان کریں',
    scanSignInBody: 'AI فوڈ اسکین اور آپ کے کھانوں کی ڈائری کے لیے VitalHive اکاؤنٹ ضروری ہے تاکہ سرور انہیں محفوظ طریقے سے چلا اور محفوظ کر سکے۔ نیچے دستی اندراج آف لائن بھی کام کرتا ہے۔',
    photoPermission: 'تصویر کی اجازت',
    photoPermissionBody: 'کھانے کی تصویر اسکین کرنے کے لیے تصویر تک رسائی کی اجازت دیں۔ آپ نیچے دستی طور پر بھی کھانا درج کر سکتے ہیں۔',
    scanFailed: 'اسکین مکمل نہیں ہو سکا۔ کچھ محفوظ نہیں ہوا — اپنا کنکشن چیک کر کے دوبارہ کوشش کریں۔',
    scanPrivacy: 'آپ کی تصویر اور تفصیل تجزیے کے لیے Google Gemini کو بھیجی جاتی ہے؛ مفت درجے کے پرامپٹس Google کی مصنوعات بہتر بنانے کے لیے استعمال ہو سکتے ہیں۔',
    estimateDisclaimer: 'یہ صرف AI کا اندازہ ہے — مقدار اور غذائیت مختلف ہو سکتی ہے۔ یہ طبی مشورہ نہیں۔',
    savedToJournal: 'آپ کے کھانوں کی ڈائری میں محفوظ ہو گیا', notSavedYet: 'ڈائری میں محفوظ نہیں ہوا',
    portion: 'مقدار', portionHalf: 'آدھا', portionRegular: 'عام', portionLarge: 'بڑا', portionDouble: 'دوگنا',
    portionSaveFailed: 'مقدار محفوظ نہیں ہو سکی — پچھلی مقدار دکھائی جا رہی ہے۔',
    protein: 'پروٹین', carbs: 'کاربوہائیڈریٹس', fat: 'چکنائی', fiber: 'فائبر', sugar: 'چینی', sodium: 'سوڈیم',
    mealHealthScore: 'کھانے کا صحت اسکور', ofDailyGoal: 'آپ کے {goal} kcal روزانہ ہدف کا {percent}%',
    digestion: 'ہاضمہ', digestionTime: 'متوقع ہاضمے کا وقت', heaviness: 'بھاری پن',
    burnItOff: 'اسے جلائیں', walking: 'چہل قدمی', running: 'دوڑ', cycling: 'سائیکل', minutesShort: 'منٹ',
    positives: 'اچھی باتیں', watchOuts: 'احتیاط', healthierSwap: 'صحت مند متبادل',
    nextMeal: 'اگلے کھانے کا خیال', detectedItems: 'پہچانے گئے کھانے', sure: '{percent}% یقین',
    mealJournal: 'کھانوں کی ڈائری', journalToday: 'آج: {count} کھانے · تقریباً {kcal} kcal',
    journalEmpty: 'ابھی کوئی محفوظ کھانا نہیں۔ اوپر اپنی پہلی پلیٹ اسکین کریں اور وہ تصویر کے ساتھ یہاں نظر آئے گی۔',
    journalFailed: 'کھانوں کی ڈائری لوڈ نہیں ہو سکی۔ کنکشن چیک کر کے دوبارہ کوشش کریں۔',
    journalSignIn: 'اپنے محفوظ کھانے تصاویر اور AI تجزیے کے ساتھ دیکھنے کے لیے سائن ان کریں۔',
    loadMore: 'مزید کھانے لوڈ کریں', mealDetail: 'کھانے کی تفصیل', close: 'بند کریں',
    editDescription: 'تفصیل میں ترمیم کریں', saveDescription: 'تفصیل محفوظ کریں',
    descriptionSaved: 'تفصیل محفوظ ہو گئی', descriptionSaveFailed: 'تفصیل محفوظ نہیں ہو سکی۔ دوبارہ کوشش کریں۔',
    deleteMeal: 'کھانا حذف کریں', deleteMealTitle: 'یہ کھانا حذف کریں؟',
    deleteMealBody: 'اس سے تصویر اور اس کا AI تجزیہ آپ کی ڈائری سے ختم ہو جائے گا۔ یہ عمل واپس نہیں ہو سکتا۔',
    cancel: 'منسوخ کریں', delete: 'حذف کریں', mealDeleted: 'کھانا حذف ہو گیا',
    deleteFailed: 'کھانا حذف نہیں ہو سکا۔ دوبارہ کوشش کریں۔',
    detailFailed: 'یہ کھانا لوڈ نہیں ہو سکا۔ کنکشن چیک کر کے دوبارہ کوشش کریں۔',
    logMeal: 'کھانا درج کریں', searchFoods: 'بریانی، دال، روٹی تلاش کریں…',
    balancePlate: 'پلیٹ متوازن رکھیں', balancePlateSub: 'آدھی سبزیاں، چوتھائی پروٹین، چوتھائی روٹی یا چاول',
    tip: 'مشورہ', aiEstimateBadge: 'AI اندازہ', yourPhotoBadge: 'آپ کی تصویر', aiScanBadge: 'AI اسکین',
    aiScanningBadge: 'AI اسکین جاری ہے…',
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
  PORTION_MULTIPLIERS, MACRO_DAILY_REF, normalizeFoodScan, normalizeTotals,
  scaleTotals, scaleBurn, burnEquivalents, formatMacro, macroBarFraction,
  healthBand, normalizeMealSummary, normalizeMealsList, normalizeMealDetail, fmt,
};
