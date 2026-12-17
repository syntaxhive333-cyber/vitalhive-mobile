'use strict';
// Plain-node unit tests: node tests/vital.test.js
const assert = require('assert');
const pure = require('../lib/pure');

let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}

ok('healthScore empty day is 0', () => {
  assert.strictEqual(pure.healthScore({}, null), 0);
});
ok('healthScore perfect day is 100', () => {
  const day = { steps: 10000, waterMl: 2500, sleepMinutes: 480, activeMinutes: 30, mood: 5, workouts: [{ type: 'Yoga', minutes: 20 }] };
  assert.strictEqual(pure.healthScore(day, null), 100);
});
ok('healthScore partial day is weighted', () => {
  // steps half = 15, water half = 10, sleep full = 20, rest 0 => 45
  const day = { steps: 5000, waterMl: 1250, sleepMinutes: 480 };
  assert.strictEqual(pure.healthScore(day, null), 45);
});
ok('healthScore caps over-goal values', () => {
  const day = { steps: 40000, waterMl: 9000, sleepMinutes: 900, activeMinutes: 300, mood: 9, workouts: [{ minutes: 120 }] };
  assert.strictEqual(pure.healthScore(day, null), 100);
});
ok('scoreLabel bands', () => {
  assert.strictEqual(pure.scoreLabel(90), 'Excellent');
  assert.strictEqual(pure.scoreLabel(10), 'Just starting');
});
ok('dateKey/addDays/lastNDays', () => {
  assert.strictEqual(pure.addDays('2026-12-17', 1), '2026-12-18');
  assert.strictEqual(pure.addDays('2026-12-31', 1), '2027-01-01');
  const days = pure.lastNDays(7, '2026-12-17');
  assert.strictEqual(days.length, 7);
  assert.strictEqual(days[6], '2026-12-17');
  assert.strictEqual(days[0], '2026-12-11');
});
ok('streak counts consecutive active days', () => {
  const days = {
    '2026-12-17': { steps: 100 },
    '2026-12-16': { waterMl: 500 },
    '2026-12-15': { steps: 0, waterMl: 0 },
    '2026-12-14': { steps: 5000 },
  };
  assert.strictEqual(pure.streak(days, '2026-12-17'), 2);
});
ok('streak survives an empty today', () => {
  const days = { '2026-12-16': { steps: 100 }, '2026-12-15': { steps: 100 } };
  assert.strictEqual(pure.streak(days, '2026-12-17'), 2);
});
ok('missions reflect progress and done flags', () => {
  const list = pure.missions({ steps: 10000, waterMl: 1000, mood: 4 }, null);
  const steps = list.find((m) => m.id === 'steps');
  const water = list.find((m) => m.id === 'water');
  assert.strictEqual(steps.done, true);
  assert.strictEqual(water.done, false);
  assert.strictEqual(list.find((m) => m.id === 'mood').done, true);
});
ok('badges earned from history', () => {
  const days = { '2026-12-17': { steps: 60000, waterMl: 2500, workouts: [{}, {}, {}, {}, {}] } };
  const list = pure.badges(days, 7);
  assert.strictEqual(list.find((b) => b.id === 'steps-50k').earned, true);
  assert.strictEqual(list.find((b) => b.id === 'workouts-5').earned, true);
  assert.strictEqual(list.find((b) => b.id === 'streak-7').earned, true);
  assert.strictEqual(list.find((b) => b.id === 'hydrated').earned, false);
});
ok('biryani estimate for 300g', () => {
  const biryani = pure.FOODS.find((f) => f.id === 'chicken-biryani');
  const est = pure.estimateFood(biryani, 300);
  assert.strictEqual(est.kcal, 492);
  assert.strictEqual(est.protein, 25.5);
});
ok('food search matches English and Urdu', () => {
  assert.ok(pure.searchFoods('biryani').length >= 1);
  assert.ok(pure.searchFoods('بریانی').length >= 1);
  assert.strictEqual(pure.searchFoods('zzzz').length, 0);
  assert.strictEqual(pure.searchFoods('').length, pure.FOODS.length);
});
ok('bmi and water goal', () => {
  assert.strictEqual(pure.bmi(70, 175), 22.9);
  assert.strictEqual(pure.bmi(null, 175), null);
  assert.strictEqual(pure.waterGoalMl(70), 2450);
  assert.strictEqual(pure.waterGoalMl(null), 2500);
});
ok('steps conversions', () => {
  assert.ok(pure.stepsToKm(10000, 175) > 7 && pure.stepsToKm(10000, 175) < 7.5);
  assert.strictEqual(pure.stepsToCalories(10000, 70), 399);
});
ok('queue enqueue replaces same key, dequeue removes', () => {
  let q = pure.enqueue([], { key: 'activity:2026-12-17', type: 'activity', payload: { steps: 1 } });
  q = pure.enqueue(q, { key: 'activity:2026-12-17', type: 'activity', payload: { steps: 2 } });
  q = pure.enqueue(q, { key: 'food:1', type: 'food-log', payload: {} });
  assert.strictEqual(q.length, 2);
  assert.strictEqual(q.find((i) => i.key.startsWith('activity')).payload.steps, 2);
  q = pure.dequeue(q, 'food:1');
  assert.strictEqual(q.length, 1);
});
ok('mergeDay server wins, nulls ignored', () => {
  const merged = pure.mergeDay({ steps: 100, waterMl: 500 }, { steps: 200, waterMl: null, mood: 4 });
  assert.strictEqual(merged.steps, 200);
  assert.strictEqual(merged.waterMl, 500);
  assert.strictEqual(merged.mood, 4);
});
ok('morning plan and evening review shape', () => {
  const plan = pure.morningPlan({ sleepMinutes: 300 }, null, 'Ahmed');
  assert.ok(plan.title.includes('Ahmed'));
  assert.ok(plan.items.length >= 3);
  const review = pure.eveningReview({ steps: 12000, waterMl: 2600, workouts: [{ type: 'Yoga' }] }, null);
  assert.ok(review.wins.length >= 2);
});
ok('coach fallback is topic aware and disclaimed', () => {
  const water = pure.coachFallback('how much water?', { waterMl: 500 }, null);
  assert.ok(water.reply.includes('500'));
  assert.ok(water.reply.includes('not medical advice'));
  assert.ok(water.suggestions.length >= 3);
  const biryani = pure.coachFallback('is biryani ok?', {}, null);
  assert.ok(biryani.reply.toLowerCase().includes('biryani'));
});
ok('i18n English/Urdu with fallback', () => {
  assert.strictEqual(pure.t('en', 'today'), 'Today');
  assert.strictEqual(pure.t('ur', 'today'), 'آج');
  assert.strictEqual(pure.t('ur', 'nonexistent-key'), 'nonexistent-key');
  assert.strictEqual(pure.t('xx', 'water'), 'Water');
});

ok('normalizeFoodScan full contract', () => {
  const res = pure.normalizeFoodScan({
    ok: true, mealName: 'Chicken Biryani', aiDescription: 'Spiced rice with chicken',
    userDescription: 'less oil', estimate: true, source: 'gemini', savedMealId: 42,
    items: [{ name: 'Biryani', portionGrams: 300, kcal: 492, protein: 25.5, carbs: 66, fat: 13.8, fiber: 3, sugar: 2, sodiumMg: 800, confidence: 0.9 }],
    totals: { kcal: 520, protein: 27, carbs: 68, fat: 14, fiber: 3.5, sugar: 4, sodiumMg: 850, waterMl: 120 },
    healthScore: 62, healthVerdict: 'Tasty, watch portions',
    digestion: { estimatedTime: '3-4 hours', heaviness: 'Heavy', notes: 'Rich meal', tips: ['Walk 10 minutes'] },
    burnEquivalents: { walkingMinutes: 130, runningMinutes: 52, cyclingMinutes: 74 },
    dailyContext: { percentOfDailyGoal: 24, dailyGoalKcal: 2200 },
    positives: ['Good protein'], watchOuts: ['High sodium'],
    healthierSwap: 'Brown rice + extra salad', nextMealSuggestion: 'Light daal soup', totalKcal: 520,
  });
  assert.strictEqual(res.mealName, 'Chicken Biryani');
  assert.strictEqual(res.totals.kcal, 520);
  assert.strictEqual(res.items[0].confidence, 90);
  assert.strictEqual(res.savedMealId, 42);
  assert.strictEqual(res.digestion.tips.length, 1);
  assert.strictEqual(res.dailyContext.percentOfDailyGoal, 24);
});
ok('normalizeFoodScan legacy scan shape', () => {
  const res = pure.normalizeFoodScan({ scan: { name: 'Daal', calories: 232, protein: 14.4, carbs: 32, fat: 4.8, portion: '200g' } });
  assert.strictEqual(res.mealName, 'Daal');
  assert.strictEqual(res.totals.kcal, 232);
  assert.strictEqual(res.totals.protein, 14.4);
  assert.strictEqual(res.healthScore, null);
  assert.ok(res.burnEquivalents.walkingMinutes > 0); // fallback estimate
  assert.strictEqual(res.dailyContext.dailyGoalKcal, 2200);
});
ok('normalizeFoodScan items/totalKcal only derives totals', () => {
  const res = pure.normalizeFoodScan({
    items: [
      { name: 'Roti', kcal: 106, protein: 3.6, carbs: 19.2, fat: 1.4 },
      { name: 'Daal', kcal: 232, protein: 14.4, carbs: 32, fat: 4.8 },
    ],
    totalKcal: 338,
  });
  assert.strictEqual(res.totals.kcal, 338);
  assert.strictEqual(res.totals.protein, 18);
  assert.ok(res.mealName.includes('Roti'));
  assert.strictEqual(pure.normalizeFoodScan(null), null);
  assert.strictEqual(pure.normalizeFoodScan({ ok: true }), null);
});
ok('scaleTotals portion rescale without compounding', () => {
  const base = { kcal: 520, protein: 27, carbs: 68, fat: 14, fiber: 3.5, sugar: 4, sodiumMg: 851, waterMl: 120 };
  assert.strictEqual(pure.scaleTotals(base, 0.5).kcal, 260);
  assert.strictEqual(pure.scaleTotals(base, 1.5).kcal, 780);
  assert.strictEqual(pure.scaleTotals(base, 2).protein, 54);
  assert.strictEqual(pure.scaleTotals(base, 2).sodiumMg, 1702);
  assert.strictEqual(pure.scaleTotals(base, 3).kcal, 520); // invalid multiplier -> 1x
  assert.strictEqual(pure.scaleBurn({ walkingMinutes: 130 }, 0.5).walkingMinutes, 65);
});
ok('macro formatting, bar fraction, health band', () => {
  assert.strictEqual(pure.formatMacro(27.04, 'g'), '27 g');
  assert.strictEqual(pure.formatMacro(3.5, 'g'), '3.5 g');
  assert.strictEqual(pure.formatMacro(850.6, 'mg'), '851 mg');
  assert.strictEqual(pure.macroBarFraction('protein', 50), 0.5);
  assert.strictEqual(pure.macroBarFraction('sodiumMg', 9999), 1);
  assert.strictEqual(pure.macroBarFraction('nope', 10), 0);
  assert.strictEqual(pure.healthBand(80), 'great');
  assert.strictEqual(pure.healthBand(20), 'heavy');
  assert.strictEqual(pure.healthBand(null), 'unknown');
});
ok('normalizeMealsList + meal detail wrapper and flat', () => {
  const list = pure.normalizeMealsList({
    ok: true, total: 2, todayCount: 1, todayKcal: 520,
    meals: [
      { id: 7, thumbDataUrl: 'data:image/jpeg;base64,x', mealName: 'Biryani', description: '', kcal: 520, healthScore: 62, createdAt: '2026-12-17T10:00:00Z' },
      { mealName: 'No id dropped', kcal: 10 },
    ],
  });
  assert.strictEqual(list.meals.length, 1);
  assert.strictEqual(list.todayKcal, 520);
  const wrapped = pure.normalizeMealDetail({
    ok: true,
    meal: { id: 7, imageDataUrl: 'data:image/jpeg;base64,y', description: 'less oil', totalKcal: 520, healthScore: 62, createdAt: '2026-12-17T10:00:00Z', ai: { mealName: 'Biryani', totals: { kcal: 520, protein: 27 }, healthScore: 62 } },
  });
  assert.strictEqual(wrapped.id, 7);
  assert.strictEqual(wrapped.ai.mealName, 'Biryani');
  assert.strictEqual(wrapped.description, 'less oil');
  const flat = pure.normalizeMealDetail({ id: 8, imageDataUrl: null, description: '', totalKcal: 300, healthScore: 70, createdAt: null });
  assert.strictEqual(flat.totalKcal, 300);
  assert.strictEqual(flat.healthScore, 70);
});
ok('food scan strings exist in English and Urdu, fmt fills vars', () => {
  const keys = ['aiFoodScan', 'capturePhoto', 'uploadPhoto', 'describeOptional', 'scanMeal', 'scanning',
    'mealJournal', 'journalToday', 'digestion', 'burnItOff', 'healthierSwap', 'nextMeal',
    'deleteMealTitle', 'estimateDisclaimer', 'savedToJournal', 'portionHalf'];
  keys.forEach((k) => {
    assert.ok(pure.STRINGS.en[k], 'en ' + k);
    assert.ok(pure.STRINGS.ur[k], 'ur ' + k);
    assert.notStrictEqual(pure.STRINGS.ur[k], pure.STRINGS.en[k], 'ur differs ' + k);
  });
  assert.strictEqual(pure.fmt('Today: {count} meals · ~{kcal} kcal', { count: 2, kcal: 900 }), 'Today: 2 meals · ~900 kcal');
});

ok('stride height-based with 0.75m default, cadence speed', () => {
  assert.strictEqual(pure.strideMeters(null), 0.75);
  assert.strictEqual(pure.strideMeters(175), 0.724);
  assert.strictEqual(pure.stepsToKm(10000, null), 7.5);
  // 100 steps/min x 0.724 m = 4.34 km/h
  assert.strictEqual(pure.cadenceSpeedKmh(100, 175), 4.3);
  assert.strictEqual(pure.cadenceSpeedKmh(0, 175), 0);
  assert.strictEqual(pure.speedFromDistanceTime(5, 60), 5);
  assert.strictEqual(pure.speedFromDistanceTime(5, 0), 0);
  assert.strictEqual(pure.estimateActiveMinutes(5230), 52);
});

ok('pedometer auto-save debounce: 50 steps or 30s', () => {
  assert.strictEqual(pure.shouldAutoSavePedometer(1000, 1049, 0, 10000), false);
  assert.strictEqual(pure.shouldAutoSavePedometer(1000, 1050, 0, 10000), true);
  assert.strictEqual(pure.shouldAutoSavePedometer(1000, 1010, 0, 30000), true);
  assert.strictEqual(pure.shouldAutoSavePedometer(1000, 1000, 0, 999999), false);
});

ok('Health Connect aggregate buckets parse per day', () => {
  const days = pure.aggregateHealthConnect({
    stepsBuckets: [
      { startTime: '2026-12-16T00:00:00', endTime: '2026-12-17T00:00:00', result: { COUNT_TOTAL: 8200 } },
      { startTime: '2026-12-17T00:00:00', endTime: '2026-12-18T00:00:00', result: { COUNT_TOTAL: 3400 } },
    ],
    distanceBuckets: [
      { startTime: '2026-12-17T00:00:00', result: { DISTANCE: { inMeters: 2510, inKilometers: 2.51 } } },
    ],
    caloriesBuckets: [
      { startTime: '2026-12-17T00:00:00', result: { ACTIVE_CALORIES_TOTAL: { inKilocalories: 148, inCalories: 148000 } } },
    ],
    exerciseBuckets: [
      { startTime: '2026-12-17T00:00:00', result: { EXERCISE_DURATION_TOTAL: { inSeconds: 1800 } } },
    ],
    speedBuckets: [
      { startTime: '2026-12-17T00:00:00', result: {
        SPEED_AVG: { inKilometersPerHour: 5.0, inMetersPerSecond: 1.39 },
        SPEED_MAX: { inKilometersPerHour: 8.2, inMetersPerSecond: 2.28 },
      } },
    ],
  });
  assert.strictEqual(days['2026-12-16'].steps, 8200);
  assert.strictEqual(days['2026-12-17'].steps, 3400);
  assert.strictEqual(days['2026-12-17'].distanceKm, 2.51);
  assert.strictEqual(days['2026-12-17'].calories, 148);
  assert.strictEqual(days['2026-12-17'].activeMinutes, 30);
  assert.strictEqual(days['2026-12-17'].avgSpeedKmh, 5);
  assert.strictEqual(days['2026-12-17'].maxSpeedKmh, 8.2);
});

ok('Health Connect raw records bucket and split across midnight', () => {
  // Local times: build from local components so the test is timezone-safe.
  const start = new Date(2026, 11, 16, 23, 30).toISOString();
  const end = new Date(2026, 11, 17, 0, 30).toISOString();
  const days = pure.aggregateHealthConnect({
    stepsRecords: [{ startTime: start, endTime: end, count: 600 }],
    distanceRecords: [{ startTime: start, endTime: end, distance: { inMeters: 420, inKilometers: 0.42 } }],
    caloriesRecords: [{ startTime: start, endTime: end, energy: { inKilocalories: 30 } }],
    exerciseRecords: [{ startTime: start, endTime: end, exerciseType: 79 }],
    speedRecords: [{ startTime: start, endTime: end, samples: [
      { time: start, speed: { inKilometersPerHour: 4 } },
      { time: end, speed: { inKilometersPerHour: 6 } },
    ] }],
  });
  assert.strictEqual(days['2026-12-16'].steps, 300);
  assert.strictEqual(days['2026-12-17'].steps, 300);
  assert.strictEqual(days['2026-12-16'].distanceKm, 0.21);
  assert.strictEqual(days['2026-12-17'].calories, 15);
  assert.strictEqual(days['2026-12-16'].activeMinutes, 30);
  assert.strictEqual(days['2026-12-17'].activeMinutes, 30);
  assert.strictEqual(days['2026-12-16'].maxSpeedKmh, 4);
  assert.strictEqual(days['2026-12-17'].maxSpeedKmh, 6);
});

ok('aggregate vs raw records take max, never sum (no double count)', () => {
  const days = pure.aggregateHealthConnect({
    stepsBuckets: [{ startTime: '2026-12-17T00:00:00', result: { COUNT_TOTAL: 5000 } }],
    stepsRecords: [{
      startTime: new Date(2026, 11, 17, 9, 0).toISOString(),
      endTime: new Date(2026, 11, 17, 10, 0).toISOString(), count: 4800,
    }],
  });
  assert.strictEqual(days['2026-12-17'].steps, 5000);
});

ok('avg speed derived from exercise distance/time without Speed records', () => {
  const days = pure.aggregateHealthConnect({
    distanceBuckets: [{ startTime: '2026-12-17T00:00:00', result: { DISTANCE: { inKilometers: 3 } } }],
    exerciseBuckets: [{ startTime: '2026-12-17T00:00:00', result: { EXERCISE_DURATION_TOTAL: { inSeconds: 1800 } } }],
  });
  assert.strictEqual(days['2026-12-17'].avgSpeedKmh, 6);
});

ok('mergeTrackedDay max-merges and preserves other fields', () => {
  const merged = pure.mergeTrackedDay(
    { date: '2026-12-17', steps: 6000, distanceKm: 4.1, calories: 200, activeMinutes: 45, waterMl: 1500, mood: 4 },
    { date: '2026-12-17', steps: 5200, distanceKm: 4.6, calories: 180, activeMinutes: 30, avgSpeedKmh: 5.2, maxSpeedKmh: 7.9 },
  );
  assert.strictEqual(merged.steps, 6000); // server/pedometer higher wins
  assert.strictEqual(merged.distanceKm, 4.6); // Health Connect higher wins
  assert.strictEqual(merged.calories, 200);
  assert.strictEqual(merged.activeMinutes, 45);
  assert.strictEqual(merged.waterMl, 1500);
  assert.strictEqual(merged.mood, 4);
  assert.strictEqual(merged.maxSpeedKmh, 7.9);
  const fresh = pure.mergeTrackedDay(null, { date: '2026-12-17', steps: 10 });
  assert.strictEqual(fresh.steps, 10);
});

ok('activity payload carries tracking source and speed', () => {
  const payload = pure.buildActivityPayload(
    { date: '2026-12-17', steps: 3400.4, distanceKm: 2.514, calories: 148, activeMinutes: 30, avgSpeedKmh: 5.04, maxSpeedKmh: 8.21 },
    'health_connect',
  );
  assert.strictEqual(payload.tracking_source, 'health_connect');
  assert.strictEqual(payload.steps, 3400);
  assert.strictEqual(payload.distanceKm, 2.51);
  assert.strictEqual(payload.avgSpeedKmh, 5);
  assert.strictEqual(payload.max_speed_kmh, 8.2);
  assert.strictEqual(pure.hasTrackedData({ steps: 0, distanceKm: 0 }), false);
  assert.strictEqual(pure.hasTrackedData({ steps: 1 }), true);
});

ok('bucketDayKey local bucket vs instant', () => {
  assert.strictEqual(pure.bucketDayKey('2026-12-17T00:00:00'), '2026-12-17');
  const instant = new Date(2026, 11, 17, 23, 30).toISOString();
  assert.strictEqual(pure.bucketDayKey(instant), '2026-12-17');
  assert.strictEqual(pure.bucketDayKey(null), null);
  assert.strictEqual(pure.bucketDayKey('not-a-date'), null);
});

ok('tracking strings exist in English and Urdu', () => {
  const keys = ['autoTracking', 'turnOnTracking', 'hcConnected', 'hcDenied', 'hcUnavailable',
    'getHealthConnect', 'lastSynced', 'distance', 'speed', 'correction', 'backgroundNote'];
  keys.forEach((k) => {
    assert.ok(pure.STRINGS.en[k], 'en ' + k);
    assert.ok(pure.STRINGS.ur[k], 'ur ' + k);
    assert.notStrictEqual(pure.STRINGS.ur[k], pure.STRINGS.en[k], 'ur differs ' + k);
  });
});


console.log('\n' + passed + ' tests passed');
