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

console.log('\n' + passed + ' tests passed');
