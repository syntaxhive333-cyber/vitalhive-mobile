// VitalHive — daily AI health companion (Android, Expo React Native).
// Approved design: glossy Apple-style frosted glass, mint gradient mesh,
// Sora headings + Plus Jakarta Sans UI, floating tab bar with raised AI button.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, Easing, Image, KeyboardAvoidingView,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Pedometer } from 'expo-sensors';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import { useFonts, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

import pure from './lib/pure';
import { api, setToken, API_URL, ApiError } from './lib/api';
import { saveToken, loadToken, clearToken, cacheGet, cacheSet } from './lib/storage';
import { updateInfo, checkForUpdate, downloadUpdate, restartToInstall, launchUpdateCheck } from './lib/updates';
import {
  getHealthConnectStatus, requestHealthConnectPermissions, syncHealthConnect,
  registerBackgroundSync, openHealthConnectSettings, openHealthConnectPlayStore,
} from './lib/tracking';

const {
  dateKey, addDays, lastNDays, DEFAULT_GOALS, healthScore, scoreLabel, streak: calcStreak,
  missions: calcMissions, badges: calcBadges, FOODS, estimateFood, searchFoods, bmi,
  waterGoalMl, stepsToKm, stepsToCalories, enqueue, dequeue, mergeDay, morningPlan,
  eveningReview, coachFallback, t, PORTION_MULTIPLIERS, MACRO_DAILY_REF,
  normalizeFoodScan, scaleTotals, scaleBurn, formatMacro, healthBand,
  normalizeMealsList, normalizeMealDetail, fmt,
  cadenceSpeedKmh, estimateActiveMinutes, shouldAutoSavePedometer,
  mergeTrackedDay, buildActivityPayload,
} = pure;

// Approved design tokens
const INK = '#0a2e28';
const MUTED = '#5b7a72';
const TEAL = '#0b6b5c';
const EMERALD = '#10b981';
const LIME = '#a3e635';
const AMBER = '#f59e0b';
const ORANGE = '#f97316';
const CORAL = '#fb7185';
const SKY = '#38bdf8';
const VIOLET = '#8b7cf6';
const NIGHT = '#0d2b26';
const GLASS = 'rgba(255,255,255,0.58)';
const GLASS_STRONG = 'rgba(255,255,255,0.78)';
const GLASS_BORDER = 'rgba(255,255,255,0.75)';
const HEAD = 'Sora_800ExtraBold';
const HEAD2 = 'Sora_700Bold';
const BODY = 'PlusJakartaSans_500Medium';
const BODY_R = 'PlusJakartaSans_400Regular';
const BODY_SB = 'PlusJakartaSans_600SemiBold';
const BODY_B = 'PlusJakartaSans_700Bold';
const BODY_XB = 'PlusJakartaSans_800ExtraBold';

const PHOTOS = {
  welcome: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=1000&q=80&auto=format&fit=crop',
  run: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?w=900&q=80&auto=format&fit=crop',
  walk: 'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=900&q=80&auto=format&fit=crop',
  forest: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=900&q=80&auto=format&fit=crop',
  meditate: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=900&q=80&auto=format&fit=crop',
  biryani: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=900&q=80&auto=format&fit=crop',
  curry: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=900&q=80&auto=format&fit=crop',
  salad: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=900&q=80&auto=format&fit=crop',
  foodTable: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=900&q=80&auto=format&fit=crop',
  sleep: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?w=900&q=80&auto=format&fit=crop',
  yoga: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=900&q=80&auto=format&fit=crop',
  gym: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=900&q=80&auto=format&fit=crop',
  stretch: 'https://images.unsplash.com/photo-1552196563-55cd4e45efb3?w=900&q=80&auto=format&fit=crop',
};

const WORKOUTS = [
  { id: 'morning-walk', title: 'Morning Walk', type: 'Walking', minutes: 20, kcal: 90, level: 'Easy', photo: PHOTOS.walk, steps: ['Warm up with 2 minutes of easy walking', 'Walk briskly — you should be able to talk, not sing', 'Cool down slowly for the last 2 minutes'] },
  { id: 'home-strength', title: 'Home Strength', type: 'Strength', minutes: 25, kcal: 160, level: 'Medium', photo: PHOTOS.gym, steps: ['10 squats, rest 30 seconds', '8 wall push-ups, rest 30 seconds', 'Repeat the circuit 3 times'] },
  { id: 'yoga-flow', title: 'Yoga Flow', type: 'Yoga', minutes: 15, kcal: 70, level: 'Easy', photo: PHOTOS.yoga, steps: ['Cat-cow stretches, 1 minute', 'Sun salutation, slow and controlled', 'Finish in child\'s pose, breathing deeply'] },
  { id: 'evening-stretch', title: 'Evening Stretch', type: 'Stretching', minutes: 10, kcal: 40, level: 'Easy', photo: PHOTOS.stretch, steps: ['Neck and shoulder rolls', 'Standing forward fold, 30 seconds', 'Seated spinal twist, both sides'] },
  { id: 'run-intervals', title: 'Run Intervals', type: 'Running', minutes: 18, kcal: 210, level: 'Hard', photo: PHOTOS.run, steps: ['Jog easy for 3 minutes', 'Run fast 1 minute, walk 1 minute — repeat 6 times', 'Walk to cool down'] },
  { id: 'meditation', title: 'Guided Calm', type: 'Meditation', minutes: 8, kcal: 15, level: 'Easy', photo: PHOTOS.meditate, steps: ['Sit comfortably, close your eyes', 'Breathe in 4, hold 4, out 4', 'Notice sounds without judging them'] },
];

const MOODS = [
  { value: 1, icon: 'sad', label: 'Low', color: CORAL },
  { value: 2, icon: 'happy-outline', label: 'Meh', color: ORANGE },
  { value: 3, icon: 'happy', label: 'Okay', color: AMBER },
  { value: 4, icon: 'happy', label: 'Good', color: EMERALD },
  { value: 5, icon: 'sunny', label: 'Great', color: TEAL },
];

function emptyDay(date) {
  return { date, steps: 0, distanceKm: 0, calories: 0, activeMinutes: 0, avgSpeedKmh: 0, maxSpeedKmh: 0, waterMl: 0, sleepMinutes: 0, mood: null, weightKg: null, workouts: [] };
}

function useCountUp(target, duration = 1100) {
  const [value, setValue] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setValue(Math.round(v)));
    Animated.timing(anim, { toValue: target, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => anim.removeListener(id);
  }, [target]);
  return value;
}

function FadeSlide({ children, delay = 0, style }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 550, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

function LogoMark({ size = 56, radius = 18 }) {
  return (
    <LinearGradient colors={[TEAL, EMERALD]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center', shadowColor: TEAL, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
      <Ionicons name="pulse" size={size * 0.52} color={LIME} />
    </LinearGradient>
  );
}

function Glass({ children, style, strong }) {
  return <View style={[styles.glass, strong && styles.glassStrong, style]}>{children}</View>;
}

function GradientTile({ icon, colors, size = 46 }) {
  return (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.48} color="#fff" />
    </LinearGradient>
  );
}

function PillButton({ label, icon, onPress, colors = [TEAL, EMERALD], disabled, style }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [{ opacity: disabled ? 0.55 : pressed ? 0.88 : 1 }, style]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.pillBtn}>
        {icon ? <Ionicons name={icon} size={19} color="#fff" /> : null}
        <Text style={styles.pillBtnText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

function PhotoCard({ photo, title, subtitle, height = 170, onPress, badge }) {
  return (
    <Pressable onPress={onPress} style={{ borderRadius: 26, overflow: 'hidden', height }}>
      <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <LinearGradient colors={['transparent', 'rgba(6,32,27,0.82)']} style={StyleSheet.absoluteFill} />
      {badge ? (
        <View style={styles.photoBadge}><Text style={styles.photoBadgeText}>{badge}</Text></View>
      ) : null}
      <View style={{ position: 'absolute', left: 18, right: 18, bottom: 16 }}>
        <Text style={styles.photoTitle}>{title}</Text>
        {subtitle ? <Text style={styles.photoSub}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

function HealthRing({ score, size = 168 }) {
  const shown = useCountUp(score);
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = useRef(new Animated.Value(0)).current;
  const [frac, setFrac] = useState(0);
  useEffect(() => {
    const id = progress.addListener(({ value }) => setFrac(value));
    Animated.timing(progress, { toValue: Math.max(0, Math.min(1, score / 100)), duration: 1200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => progress.removeListener(id);
  }, [score]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <SvgGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={EMERALD} />
            <Stop offset="1" stopColor={LIME} />
          </SvgGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(11,107,92,0.14)" strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </Svg>
      <Text style={{ fontFamily: HEAD, fontSize: 52, color: INK, lineHeight: 56 }}>{shown}</Text>
      <Text style={{ fontFamily: BODY_B, fontSize: 13, color: TEAL }}>{scoreLabel(score)}</Text>
    </View>
  );
}

function ProgressBar({ value, target, colors = [EMERALD, LIME], height = 9 }) {
  const frac = target > 0 ? Math.max(0, Math.min(1, value / target)) : 0;
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: frac, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [frac]);
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: 'rgba(11,107,92,0.12)', overflow: 'hidden' }}>
      <Animated.View style={{ height: '100%', borderRadius: height / 2, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }}>
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

function Background({ children }) {
  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={['#e7f7ee', '#d9f3e4', '#eaf6f0', '#fdf6e3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.blob, { backgroundColor: 'rgba(163,230,53,0.35)', top: -70, right: -60 }]} />
      <View style={[styles.blob, { backgroundColor: 'rgba(56,189,248,0.25)', top: 260, left: -110 }]} />
      <View style={[styles.blob, { backgroundColor: 'rgba(16,185,129,0.22)', bottom: -90, right: -40 }]} />
      {children}
    </View>
  );
}

function Header({ ctx, title, subtitle }) {
  const hour = new Date().getHours();
  const greet = hour < 12 ? t(ctx.lang, 'goodMorning') : hour < 17 ? t(ctx.lang, 'goodAfternoon') : t(ctx.lang, 'goodEvening');
  const first = (ctx.profile.name || ctx.user?.name || 'Friend').split(' ')[0];
  return (
    <View style={styles.headerRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.greeting}>{title || (greet + ', ' + first)}</Text>
        <Text style={styles.greetingSub}>{subtitle || new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
      </View>
      <Pressable onPress={() => ctx.setSub('sleep')} style={styles.iconBtn}>
        <Ionicons name="notifications-outline" size={21} color={INK} />
        <View style={styles.bellDot} />
      </Pressable>
      <Pressable onPress={() => ctx.goTab('profile')}>
        <LinearGradient colors={[AMBER, ORANGE]} style={styles.avatar}>
          <Text style={styles.avatarText}>{first.slice(0, 1).toUpperCase()}</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

function SyncBanner({ ctx }) {
  const { sync } = ctx;
  if (sync.status === 'synced' || sync.status === 'idle') return null;
  const isDb = sync.status === 'dbPending';
  return (
    <View style={[styles.banner, isDb ? styles.bannerAmber : styles.bannerSky]}>
      <Ionicons name={isDb ? 'cloud-offline-outline' : sync.status === 'syncing' ? 'sync' : 'cloud-offline-outline'} size={18} color={INK} />
      <Text style={styles.bannerText}>
        {sync.status === 'syncing' ? 'Syncing…' : isDb ? t(ctx.lang, 'dbPending') : t(ctx.lang, 'offlineQueued')}
        {ctx.queue.length ? ' (' + ctx.queue.length + ' waiting)' : ''}
      </Text>
      {sync.status !== 'syncing' ? (
        <Pressable onPress={ctx.flushQueue}><Text style={styles.bannerAction}>Retry</Text></Pressable>
      ) : null}
    </View>
  );
}

function AutoTrackingCard({ ctx, compact }) {
  const { lang, today, tracking, pedometer } = ctx;
  const distanceKm = Math.max(today.distanceKm || 0, stepsToKm(today.steps || 0, ctx.profile.heightCm));
  const calories = Math.max(today.calories || 0, stepsToCalories(today.steps || 0, ctx.profile.weightKg));
  const liveSpeed = pedometer.status === 'active' && pedometer.speedKmh > 0 ? pedometer.speedKmh : 0;
  const speed = liveSpeed || today.avgSpeedKmh || 0;
  const connected = tracking.state === 'connected';
  const statusLabel = connected
    ? t(lang, 'hcConnected')
    : tracking.state === 'unavailable' || tracking.state === 'update_required'
      ? t(lang, 'foregroundOnly')
      : t(lang, 'hcPermissionNeeded');
  const body = connected
    ? t(lang, 'hcConnectedBody')
    : tracking.state === 'denied'
      ? t(lang, 'hcDenied')
      : tracking.state === 'unavailable'
        ? t(lang, 'hcUnavailable')
        : tracking.state === 'update_required'
          ? t(lang, 'hcUpdateRequired')
          : t(lang, 'trackingIntro');
  const lastSynced = tracking.lastSynced
    ? t(lang, 'lastSynced') + ': ' + new Date(tracking.lastSynced).toLocaleString()
    : t(lang, 'neverSynced');
  const metrics = [
    { icon: 'footsteps', label: t(lang, 'steps'), value: (today.steps || 0).toLocaleString() },
    { icon: 'map', label: t(lang, 'distance'), value: distanceKm.toFixed(2) + ' km' },
    { icon: 'speedometer', label: t(lang, 'speed'), value: speed ? speed.toFixed(1) + ' km/h' : '—' },
    { icon: 'flame', label: t(lang, 'activeMinutes'), value: (today.activeMinutes || 0) + ' min' },
    { icon: 'fitness', label: t(lang, 'caloriesBurned'), value: '~' + calories + ' kcal' },
  ];
  return (
    <Glass strong style={{ padding: 18, marginTop: compact ? 16 : 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <GradientTile icon="pulse" colors={[EMERALD, TEAL]} size={42} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.cardTitle}>{t(lang, 'autoTracking')}</Text>
          <Text style={styles.mutedSmall}>{statusLabel}</Text>
        </View>
        <View style={styles.autoBadge}>
          <Text style={styles.autoBadgeText}>{t(lang, 'autoBadge')}</Text>
        </View>
      </View>
      <Text style={[styles.bodyText, { marginTop: 10 }]}>{body}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
        {metrics.map((m) => (
          <View key={m.label} style={styles.trackMetric}>
            <Ionicons name={m.icon} size={17} color={TEAL} />
            <Text style={styles.trackMetricValue}>{m.value}</Text>
            <Text style={styles.mutedSmall}>{m.label}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.mutedSmall, { marginTop: 10 }]}>
        {liveSpeed ? t(lang, 'liveSpeedCadence') + ' · ' : speed ? t(lang, 'avgSpeed') + ' · ' : ''}
        {tracking.syncing ? t(lang, 'syncingTracking') : lastSynced}
        {connected ? ' · ' + t(lang, 'backgroundNote') : ''}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
        {!connected && tracking.state !== 'unavailable' && tracking.state !== 'update_required' ? (
          <PillButton
            label={tracking.state === 'denied' ? t(lang, 'retryTracking') : t(lang, 'turnOnTracking')}
            icon="pulse"
            onPress={ctx.requestTracking}
            disabled={tracking.syncing || tracking.state === 'checking'}
          />
        ) : null}
        {(tracking.state === 'unavailable' || tracking.state === 'update_required') ? (
          <PillButton label={t(lang, 'getHealthConnect')} icon="download" onPress={openHealthConnectPlayStore} />
        ) : null}
        {connected ? (
          <PillButton label={t(lang, 'syncNow')} icon="sync" onPress={ctx.syncTrackingNow} disabled={tracking.syncing} />
        ) : null}
        {tracking.state === 'denied' ? (
          <Pressable onPress={openHealthConnectSettings} style={styles.chip}>
            <Text style={styles.chipText}>{t(lang, 'openHcSettings')}</Text>
          </Pressable>
        ) : null}
      </View>
    </Glass>
  );
}

function TodayScreen({ ctx }) {
  const { today, goals, lang } = ctx;
  const score = today.healthScore != null ? today.healthScore : healthScore(today, goals);
  const plan = ctx.plan || morningPlan(today, goals, (ctx.profile.name || '').split(' ')[0]);
  const missionList = ctx.serverMissions || calcMissions(today, goals);
  const tiles = [
    { icon: 'footsteps', colors: [EMERALD, TEAL], label: t(lang, 'steps'), value: (today.steps || 0).toLocaleString(), sub: 'of ' + goals.steps.toLocaleString(), tab: 'activity' },
    { icon: 'water', colors: [SKY, '#0284c7'], label: t(lang, 'water'), value: ((today.waterMl || 0) / 1000).toFixed(2) + ' L', sub: 'of ' + (goals.waterMl / 1000) + ' L', tab: 'food' },
    { icon: 'moon', colors: [VIOLET, '#6d5df0'], label: t(lang, 'sleep'), value: today.sleepMinutes ? Math.floor(today.sleepMinutes / 60) + 'h ' + (today.sleepMinutes % 60) + 'm' : '—', sub: 'goal ' + (goals.sleepMinutes / 60) + 'h', subScreen: 'sleep' },
    { icon: 'flame', colors: [AMBER, ORANGE], label: 'Active', value: (today.activeMinutes || 0) + ' min', sub: 'goal ' + goals.activeMinutes + ' min', subScreen: 'workouts' },
  ];
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Header ctx={ctx} />
      <SyncBanner ctx={ctx} />
      <FadeSlide>
        <Glass strong style={styles.scoreCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <HealthRing score={score} />
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.cardKicker}>{t(lang, 'healthScore').toUpperCase()}</Text>
              <View style={styles.streakPill}>
                <Ionicons name="flame" size={16} color={ORANGE} />
                <Text style={styles.streakText}>{ctx.streakCount} {t(lang, 'streak')}</Text>
              </View>
              <Text style={styles.bodyText}>
                {score >= 70 ? 'Strong day. Keep the momentum going.' : score >= 40 ? 'Good progress — a walk and a glass of water lift this fast.' : 'Every log counts. Start with one small mission below.'}
              </Text>
              <Pressable onPress={ctx.showEveningReview} style={{ marginTop: 10 }}>
                <Text style={styles.linkText}>Evening review →</Text>
              </Pressable>
            </View>
          </View>
        </Glass>
      </FadeSlide>

      <FadeSlide delay={60}>
        <AutoTrackingCard ctx={ctx} compact />
      </FadeSlide>

      <FadeSlide delay={80}>
        <View style={[styles.nightCard, { marginTop: 16 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
            <GradientTile icon="sparkles" colors={[VIOLET, '#6d5df0']} size={38} />
            <Text style={[styles.cardTitle, { color: '#fff', marginLeft: 12, flex: 1 }]}>{plan.title || t(lang, 'morningPlan')}</Text>
          </View>
          {(plan.items || []).map((item, i) => (
            <View key={i} style={{ flexDirection: 'row', marginBottom: 8 }}>
              <Ionicons name="checkmark-circle" size={18} color={LIME} style={{ marginTop: 1 }} />
              <Text style={[styles.bodyText, { color: 'rgba(255,255,255,0.88)', flex: 1, marginLeft: 8 }]}>{item}</Text>
            </View>
          ))}
          <Pressable onPress={() => ctx.goTab('coach')}>
            <Text style={[styles.linkText, { color: LIME, marginTop: 4 }]}>Ask AI Coach about today →</Text>
          </Pressable>
        </View>
      </FadeSlide>

      <View style={styles.tileGrid}>
        {tiles.map((tile, i) => (
          <FadeSlide key={tile.label} delay={120 + i * 60} style={{ width: '48.5%' }}>
            <Pressable onPress={() => (tile.tab ? ctx.goTab(tile.tab) : ctx.setSub(tile.subScreen))}>
              <Glass style={styles.tile}>
                <GradientTile icon={tile.icon} colors={tile.colors} size={42} />
                <Text style={styles.tileValue}>{tile.value}</Text>
                <Text style={styles.tileLabel}>{tile.label} · {tile.sub}</Text>
              </Glass>
            </Pressable>
          </FadeSlide>
        ))}
      </View>

      <FadeSlide delay={200}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>{t(lang, 'missions')}</Text>
          {missionList.map((m) => (
            <View key={m.id} style={{ marginTop: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name={m.done ? 'checkmark-circle' : m.icon} size={20} color={m.done ? EMERALD : MUTED} />
                <Text style={[styles.bodyText, { flex: 1, marginLeft: 8, color: INK, fontFamily: BODY_SB }]}>{m.title}</Text>
                <Text style={styles.mutedSmall}>{Math.min(m.progress, m.target).toLocaleString()}/{m.target.toLocaleString()} {m.unit}</Text>
              </View>
              <View style={{ marginTop: 7, marginLeft: 28 }}>
                <ProgressBar value={m.progress} target={m.target} />
              </View>
            </View>
          ))}
        </Glass>
      </FadeSlide>

      <FadeSlide delay={260} style={{ marginTop: 16 }}>
        <PhotoCard photo={PHOTOS.meditate} title={t(lang, 'sleep') + ' & Mind'} subtitle="Wind down, breathe, log last night" badge="TONIGHT" onPress={() => ctx.setSub('sleep')} />
      </FadeSlide>
      <FadeSlide delay={320} style={{ marginTop: 14 }}>
        <PhotoCard photo={PHOTOS.gym} title={t(lang, 'workouts')} subtitle="Guided home sessions, no equipment" badge="MOVE" onPress={() => ctx.setSub('workouts')} />
      </FadeSlide>
      <Pressable onPress={() => ctx.setPhase('onboarding')} style={{ marginTop: 18, alignItems: 'center' }}>
        <Text style={styles.linkText}>Review your goals</Text>
      </Pressable>
    </ScrollView>
  );
}

function ActivityScreen({ ctx }) {
  const { days, goals, today, lang } = ctx;
  const keys = lastNDays(7);
  const maxSteps = Math.max(goals.steps, ...keys.map((k) => days[k]?.steps || 0), 1);
  const weekSteps = keys.reduce((s, k) => s + (days[k]?.steps || 0), 0);
  const [manual, setManual] = useState('');
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Header ctx={ctx} title={t(lang, 'activity')} subtitle="Your movement this week" />
      <SyncBanner ctx={ctx} />
      <FadeSlide>
        <Glass strong style={{ padding: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <Text style={styles.cardKicker}>TODAY · {t(lang, 'autoBadge')}</Text>
              <Text style={styles.bigNumber}>{(today.steps || 0).toLocaleString()}</Text>
              <Text style={styles.mutedSmall}>{t(lang, 'steps')} · {Math.max(today.distanceKm || 0, stepsToKm(today.steps, ctx.profile.heightCm)).toFixed(2)} km · ~{Math.max(today.calories || 0, stepsToCalories(today.steps, ctx.profile.weightKg))} kcal{(today.avgSpeedKmh || ctx.pedometer.speedKmh) ? ' · ' + (ctx.pedometer.speedKmh || today.avgSpeedKmh).toFixed(1) + ' km/h' : ''} · {today.activeMinutes || 0} min</Text>
            </View>
            <GradientTile icon="footsteps" colors={[EMERALD, TEAL]} size={52} />
          </View>
          <View style={{ marginTop: 14 }}>
            <ProgressBar value={today.steps || 0} target={goals.steps} height={11} />
            <Text style={[styles.mutedSmall, { marginTop: 6 }]}>
              {(today.steps || 0) >= goals.steps ? 'Goal reached — brilliant!' : (goals.steps - (today.steps || 0)).toLocaleString() + ' steps to your goal'}
            </Text>
          </View>
        </Glass>
      </FadeSlide>

      <FadeSlide delay={60} style={{ marginTop: 16 }}>
        <AutoTrackingCard ctx={ctx} />
      </FadeSlide>

      <FadeSlide delay={80}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>Last 7 days</Text>
          <Text style={styles.mutedSmall}>{weekSteps.toLocaleString()} steps this week</Text>
          <View style={styles.chartRow}>
            {keys.map((k) => {
              const steps = days[k]?.steps || 0;
              const h = Math.max(6, (steps / maxSteps) * 110);
              const isToday = k === dateKey(new Date());
              return (
                <View key={k} style={styles.chartCol}>
                  <Text style={styles.chartValue}>{steps ? Math.round(steps / 100) / 10 + 'k' : ''}</Text>
                  <View style={{ height: 118, justifyContent: 'flex-end' }}>
                    <LinearGradient colors={isToday ? [AMBER, ORANGE] : [EMERALD, TEAL]}
                      style={{ width: 26, height: h, borderRadius: 9 }} />
                  </View>
                  <Text style={[styles.chartDay, isToday && { color: ORANGE, fontFamily: BODY_XB }]}>
                    {new Date(k + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })}
                  </Text>
                </View>
              );
            })}
          </View>
        </Glass>
      </FadeSlide>

      <FadeSlide delay={140} style={{ marginTop: 16 }}>
        <PhotoCard photo={PHOTOS.walk} title="Morning route" subtitle={Math.max(today.distanceKm || 0, stepsToKm(today.steps, ctx.profile.heightCm)).toFixed(2) + ' km today · counted automatically'} badge="WALK" height={190} />
      </FadeSlide>

      <FadeSlide delay={200}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>{t(lang, 'correction')}</Text>
          <Text style={[styles.bodyText, { marginTop: 6 }]}>{t(lang, 'correctionBody')}</Text>
          <View style={{ flexDirection: 'row', marginTop: 14, gap: 10 }}>
            <TextInput value={manual} onChangeText={setManual} keyboardType="number-pad" placeholder={t(lang, 'correctionPlaceholder')}
              placeholderTextColor={MUTED} style={[styles.input, { flex: 1 }]} />
            <PillButton label={t(lang, 'applyCorrection')} icon="checkmark" onPress={() => {
              const n = parseInt(manual, 10);
              if (Number.isFinite(n) && n >= 0) { ctx.correctSteps(n); setManual(''); }
            }} />
          </View>
        </Glass>
      </FadeSlide>
    </ScrollView>
  );
}

function WaterCard({ ctx }) {
  const { today, goals, lang } = ctx;
  const frac = Math.max(0, Math.min(1, (today.waterMl || 0) / goals.waterMl));
  const anim = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: frac, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [frac]);
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(wave, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(wave, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Glass strong style={{ padding: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={styles.waterTank}>
          <Animated.View style={{
            position: 'absolute', left: 0, right: 0, bottom: 0,
            height: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          }}>
            <LinearGradient colors={[SKY, '#0284c7']} style={{ flex: 1 }} />
            <Animated.View style={[styles.waveLine, { transform: [{ translateX: wave.interpolate({ inputRange: [0, 1], outputRange: [-8, 8] }) }] }]} />
          </Animated.View>
          <Ionicons name="water" size={30} color={frac > 0.45 ? '#fff' : SKY} style={{ alignSelf: 'center', marginTop: 52 }} />
        </View>
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={styles.cardKicker}>{t(lang, 'water').toUpperCase()}</Text>
          <Text style={styles.bigNumber}>{((today.waterMl || 0) / 1000).toFixed(2)} L</Text>
          <Text style={styles.mutedSmall}>of {(goals.waterMl / 1000).toFixed(1)} L goal · {Math.round(frac * 100)}%</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <Pressable onPress={() => ctx.addWater(250)} style={styles.chip}><Text style={styles.chipText}>{t(lang, 'addGlass')}</Text></Pressable>
            <Pressable onPress={() => ctx.addWater(500)} style={styles.chip}><Text style={styles.chipText}>+ 500 ml bottle</Text></Pressable>
            {(today.waterMl || 0) > 0 ? (
              <Pressable onPress={() => ctx.addWater(-250)} style={styles.chip}><Text style={styles.chipText}>Undo glass</Text></Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Glass>
  );
}

function MacroBar({ label, value, unit, refKey, colors }) {
  return (
    <View style={{ marginTop: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
        <Text style={[styles.mutedSmall, { fontFamily: BODY_B, color: INK }]}>{label}</Text>
        <Text style={[styles.mutedSmall, { fontFamily: BODY_XB, color: TEAL }]}>{formatMacro(value, unit)}</Text>
      </View>
      <ProgressBar value={value} target={MACRO_DAILY_REF[refKey]} colors={colors} height={8} />
    </View>
  );
}

function InfoRow({ icon, color, title, body }) {
  if (!body) return null;
  return (
    <View style={{ flexDirection: 'row', marginTop: 12 }}>
      <GradientTile icon={icon} colors={[color, TEAL]} size={38} />
      <View style={{ flex: 1, marginLeft: 11 }}>
        <Text style={[styles.bodyText, { color: INK, fontFamily: BODY_XB, fontSize: 14 }]}>{title}</Text>
        <Text style={[styles.mutedSmall, { marginTop: 2, fontSize: 13, lineHeight: 18 }]}>{body}</Text>
      </View>
    </View>
  );
}

// Full AI analysis card, reused for a fresh scan and a journal meal detail.
// Displayed numbers always derive from the base (1x) totals via scaleTotals,
// so switching portion never compounds rounding.
function ScanResultView({ ctx, result, photoUri, multiplier, onPortion, portionBusy, saved }) {
  const { lang } = ctx;
  const totals = scaleTotals(result.totals, multiplier);
  const burn = scaleBurn(result.burnEquivalents, multiplier);
  const percent = Math.round((result.dailyContext?.percentOfDailyGoal || 0) * multiplier);
  const band = healthBand(result.healthScore);
  const bandColor = band === 'great' ? EMERALD : band === 'good' ? TEAL : band === 'okay' ? AMBER : CORAL;
  const portionLabels = { 0.5: t(lang, 'portionHalf'), 1: t(lang, 'portionRegular'), 1.5: t(lang, 'portionLarge'), 2: t(lang, 'portionDouble') };
  const macros = [
    ['protein', t(lang, 'protein'), totals.protein, 'g', [EMERALD, LIME]],
    ['carbs', t(lang, 'carbs'), totals.carbs, 'g', [AMBER, ORANGE]],
    ['fat', t(lang, 'fat'), totals.fat, 'g', [CORAL, ORANGE]],
    ['fiber', t(lang, 'fiber'), totals.fiber, 'g', [TEAL, EMERALD]],
    ['sugar', t(lang, 'sugar'), totals.sugar, 'g', [VIOLET, '#6d5df0']],
    ['sodiumMg', t(lang, 'sodium'), totals.sodiumMg, 'mg', [SKY, '#0284c7']],
  ];
  return (
    <Glass strong style={{ padding: 18, marginTop: 14 }}>
      {photoUri ? (
        <Image source={{ uri: photoUri }} style={{ height: 190, borderRadius: 20, marginBottom: 14 }} resizeMode="cover" />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.cardTitle, { fontSize: 20, lineHeight: 25 }]}>{result.mealName}</Text>
          {result.aiDescription ? (
            <Text style={[styles.mutedSmall, { marginTop: 4, fontSize: 13, lineHeight: 18 }]}>{result.aiDescription}</Text>
          ) : null}
          {result.userDescription ? (
            <Text style={[styles.mutedSmall, { marginTop: 4, fontStyle: 'italic' }]}>“{result.userDescription}”</Text>
          ) : null}
        </View>
        {result.healthScore != null ? (
          <View style={[styles.scoreBadge, { backgroundColor: bandColor }]}>
            <Text style={{ fontFamily: HEAD, fontSize: 22, color: '#fff', lineHeight: 24 }}>{result.healthScore}</Text>
            <Text style={{ fontFamily: BODY_XB, fontSize: 8.5, color: 'rgba(255,255,255,0.9)', letterSpacing: 0.6 }}>
              {t(lang, 'mealHealthScore').toUpperCase()}
            </Text>
          </View>
        ) : null}
      </View>
      {result.healthVerdict ? (
        <Text style={[styles.bodyText, { color: TEAL, fontFamily: BODY_B, marginTop: 8 }]}>{result.healthVerdict}</Text>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 12 }}>
        <Text style={[styles.bigNumber, { fontSize: 46, lineHeight: 48 }]}>~{totals.kcal.toLocaleString()}</Text>
        <Text style={[styles.bodyText, { color: INK, fontFamily: BODY_XB, marginLeft: 6, marginBottom: 7 }]}>kcal</Text>
        {totals.waterMl > 0 ? (
          <Text style={[styles.mutedSmall, { marginLeft: 10, marginBottom: 7 }]}>· {formatMacro(totals.waterMl, 'ml')} {t(lang, 'water').toLowerCase()}</Text>
        ) : null}
      </View>
      <Text style={styles.mutedSmall}>
        {fmt(t(lang, 'ofDailyGoal'), { percent, goal: (result.dailyContext?.dailyGoalKcal || 2200).toLocaleString() })}
      </Text>
      <View style={{ marginTop: 8 }}>
        <ProgressBar value={percent} target={100} colors={[EMERALD, LIME]} height={9} />
      </View>

      {macros.map(([key, label, value, unit, colors]) => (
        <MacroBar key={key} label={label} value={value} unit={unit} refKey={key} colors={colors} />
      ))}

      {result.items && result.items.length ? (
        <View style={{ marginTop: 16 }}>
          <Text style={styles.cardKicker}>{t(lang, 'detectedItems').toUpperCase()}</Text>
          {result.items.map((item, i) => (
            <View key={i} style={styles.listRow}>
              <Ionicons name="restaurant" size={16} color={EMERALD} />
              <Text style={[styles.bodyText, { flex: 1, marginLeft: 8, color: INK, fontSize: 13.5 }]}>
                {item.name}
                {item.portionGrams ? ' · ~' + Math.round(item.portionGrams * multiplier) + 'g' : ''}
                {item.confidence != null ? ' · ' + fmt(t(lang, 'sure'), { percent: item.confidence }) : ''}
              </Text>
              <Text style={[styles.mutedSmall, { fontFamily: BODY_XB, color: TEAL }]}>~{Math.round(item.kcal * multiplier)} kcal</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[styles.cardKicker, { marginTop: 18 }]}>{t(lang, 'portion').toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 9 }}>
        {PORTION_MULTIPLIERS.map((m) => (
          <Pressable key={m} disabled={portionBusy || !onPortion} onPress={() => onPortion && onPortion(m)}
            style={[styles.chip, { flex: 1, alignItems: 'center', paddingHorizontal: 4 }, multiplier === m && styles.chipActive]}>
            <Text style={[styles.chipText, { fontSize: 13 }, multiplier === m && { color: '#fff' }]}>{m}×</Text>
            <Text style={[styles.foodChipSub, multiplier === m && { color: 'rgba(255,255,255,0.85)' }]}>{portionLabels[m]}</Text>
          </Pressable>
        ))}
      </View>
      {portionBusy ? <ActivityIndicator color={TEAL} style={{ marginTop: 10 }} /> : null}

      {result.digestion ? (
        <View style={[styles.innerCard, { marginTop: 16 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="time-outline" size={19} color={TEAL} />
            <Text style={[styles.cardTitle, { fontSize: 15.5 }]}>{t(lang, 'digestion')}</Text>
          </View>
          {result.digestion.estimatedTime ? (
            <Text style={[styles.bodyText, { marginTop: 7, color: INK }]}>
              {t(lang, 'digestionTime')}: <Text style={{ fontFamily: BODY_XB }}>{result.digestion.estimatedTime}</Text>
              {result.digestion.heaviness ? ' · ' + t(lang, 'heaviness') + ': ' + result.digestion.heaviness : ''}
            </Text>
          ) : result.digestion.heaviness ? (
            <Text style={[styles.bodyText, { marginTop: 7, color: INK }]}>{t(lang, 'heaviness')}: {result.digestion.heaviness}</Text>
          ) : null}
          {result.digestion.notes ? <Text style={[styles.mutedSmall, { marginTop: 5, fontSize: 13, lineHeight: 18 }]}>{result.digestion.notes}</Text> : null}
          {(result.digestion.tips || []).map((tip, i) => (
            <View key={i} style={[styles.listRow, { marginTop: 8 }]}>
              <Ionicons name="leaf-outline" size={15} color={EMERALD} />
              <Text style={[styles.mutedSmall, { flex: 1, marginLeft: 7, fontSize: 13, lineHeight: 18 }]}>{tip}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={[styles.innerCard, { marginTop: 12 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="flame-outline" size={19} color={ORANGE} />
          <Text style={[styles.cardTitle, { fontSize: 15.5 }]}>{t(lang, 'burnItOff')}</Text>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 12 }}>
          {[
            ['walk', t(lang, 'walking'), burn.walkingMinutes],
            ['fitness', t(lang, 'running'), burn.runningMinutes],
            ['bicycle', t(lang, 'cycling'), burn.cyclingMinutes],
          ].map(([icon, label, mins]) => (
            <View key={label} style={{ flex: 1, alignItems: 'center' }}>
              <GradientTile icon={icon} colors={[AMBER, ORANGE]} size={42} />
              <Text style={{ fontFamily: HEAD2, fontSize: 17, color: INK, marginTop: 7 }}>{mins} {t(lang, 'minutesShort')}</Text>
              <Text style={styles.mutedSmall}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      {result.positives && result.positives.length ? (
        <View style={{ marginTop: 14 }}>
          <Text style={[styles.cardKicker, { color: EMERALD }]}>{t(lang, 'positives').toUpperCase()}</Text>
          {result.positives.map((p, i) => (
            <View key={i} style={[styles.listRow, { marginTop: 8 }]}>
              <Ionicons name="checkmark-circle" size={16} color={EMERALD} />
              <Text style={[styles.mutedSmall, { flex: 1, marginLeft: 7, fontSize: 13, lineHeight: 18 }]}>{p}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {result.watchOuts && result.watchOuts.length ? (
        <View style={{ marginTop: 14 }}>
          <Text style={[styles.cardKicker, { color: ORANGE }]}>{t(lang, 'watchOuts').toUpperCase()}</Text>
          {result.watchOuts.map((p, i) => (
            <View key={i} style={[styles.listRow, { marginTop: 8 }]}>
              <Ionicons name="alert-circle-outline" size={16} color={ORANGE} />
              <Text style={[styles.mutedSmall, { flex: 1, marginLeft: 7, fontSize: 13, lineHeight: 18 }]}>{p}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <InfoRow icon="swap-horizontal-outline" color={EMERALD} title={t(lang, 'healthierSwap')} body={result.healthierSwap} />
      <InfoRow icon="restaurant-outline" color={VIOLET} title={t(lang, 'nextMeal')} body={result.nextMealSuggestion} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 }}>
        <Ionicons name={saved ? 'checkmark-circle' : 'cloud-offline-outline'} size={16} color={saved ? EMERALD : MUTED} />
        <Text style={[styles.mutedSmall, { fontFamily: BODY_B, color: saved ? TEAL : MUTED }]}>
          {saved ? t(lang, 'savedToJournal') : t(lang, 'notSavedYet')}
        </Text>
      </View>
      <Text style={[styles.mutedSmall, { marginTop: 7 }]}>{t(lang, 'estimateDisclaimer')}</Text>
    </Glass>
  );
}

function mealDateLabel(createdAt) {
  if (!createdAt) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' · ' +
    d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function FoodScreen({ ctx }) {
  const { lang } = ctx;
  const signedIn = !!(ctx.user && !ctx.user.local);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(FOODS);
  const [selected, setSelected] = useState(FOODS[0]);
  const [grams, setGrams] = useState(FOODS[0].servingGrams);
  // AI scan state
  const [asset, setAsset] = useState(null); // {uri, base64, mimeType}
  const [description, setDescription] = useState('');
  const [scanState, setScanState] = useState('idle'); // idle|ready|scanning|done|error
  const [scanError, setScanError] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [multiplier, setMultiplier] = useState(1);
  const [portionBusy, setPortionBusy] = useState(false);
  // Meal journal state
  const [journal, setJournal] = useState({ total: 0, todayCount: 0, todayKcal: 0, meals: [] });
  const [journalState, setJournalState] = useState(signedIn ? 'loading' : 'signedOut'); // loading|ready|error|signedOut
  const [journalBusy, setJournalBusy] = useState(false);
  const [detail, setDetail] = useState(null); // normalizeMealDetail output
  const [detailState, setDetailState] = useState('idle'); // idle|loading|ready|error
  const [detailMultiplier, setDetailMultiplier] = useState(1);
  const [detailPortionBusy, setDetailPortionBusy] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const scanAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(scanAnim, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(scanAnim, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  useEffect(() => {
    let alive = true;
    const local = searchFoods(query);
    setResults(local);
    if (query.trim().length >= 2 && signedIn) {
      api.foods(query).then((res) => {
        if (alive && res.foods && res.foods.length) setResults(res.foods);
      }).catch(() => { /* local catalogue stays */ });
    }
    return () => { alive = false; };
  }, [query]);

  const loadJournal = useCallback(async (offset = 0) => {
    if (!signedIn) { setJournalState('signedOut'); return; }
    if (offset === 0) setJournalState((s) => (s === 'ready' ? s : 'loading'));
    setJournalBusy(true);
    try {
      const res = await api.meals({ limit: 20, offset });
      const page = normalizeMealsList(res);
      setJournal((prev) => offset === 0 ? page : { ...page, meals: prev.meals.concat(page.meals) });
      setJournalState('ready');
    } catch (e) {
      // Honest error; never show a fake/empty journal as if it loaded.
      if (offset === 0) setJournalState('error');
      else Alert.alert(t(lang, 'mealJournal'), t(lang, 'journalFailed'));
    } finally {
      setJournalBusy(false);
    }
  }, [signedIn, lang]);

  // FoodScreen remounts on every tab switch, so mount == screen focus.
  useEffect(() => { loadJournal(0); }, [loadJournal]);

  const est = estimateFood(selected, grams);

  const pickPhoto = async (fromCamera) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t(lang, 'photoPermission'), t(lang, 'photoPermissionBody'));
      return;
    }
    // expo-image-picker (SDK 58) has quality compression but no resize option,
    // and no image-manipulator dep is bundled (OTA-safe), so quality 0.6 is
    // the client-side compression; the optional thumb is omitted and the
    // server derives its own thumbnail from the saved image.
    const options = { mediaTypes: ['images'], quality: 0.6, base64: true };
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (!res.canceled && res.assets && res.assets[0]) {
      const a = res.assets[0];
      setAsset({ uri: a.uri, base64: a.base64 || null, mimeType: a.mimeType || 'image/jpeg' });
      setScanResult(null);
      setScanError('');
      setMultiplier(1);
      setScanState(a.base64 ? 'ready' : 'error');
      if (!a.base64) setScanError(t(lang, 'scanFailed'));
    }
  };

  const runScan = async () => {
    if (!asset || !asset.base64) return;
    if (!signedIn) {
      Alert.alert(t(lang, 'scanSignIn'), t(lang, 'scanSignInBody'));
      return;
    }
    setScanState('scanning');
    setScanError('');
    setScanResult(null);
    try {
      const res = await api.foodScan({
        imageBase64: asset.base64,
        mimeType: asset.mimeType,
        description: description.trim() || undefined,
        save: true,
      });
      const normalized = normalizeFoodScan(res);
      if (!normalized) throw new Error(t(lang, 'scanFailed'));
      setScanResult(normalized);
      setMultiplier(normalized.portionMultiplier || 1);
      setScanState('done');
      loadJournal(0); // saved meal (photo + analysis) joins the journal
    } catch (e) {
      setScanState('error');
      setScanError(t(lang, 'scanFailed') + (e && e.message ? '\n' + e.message : ''));
    }
  };

  const changePortion = async (next, mealId, current, setCurrent, setBusy) => {
    if (next === current) return;
    if (!mealId) { setCurrent(next); return; } // display-only until saved
    setBusy(true);
    const previous = current;
    setCurrent(next);
    try {
      await api.updateMeal(mealId, { portionMultiplier: next });
      loadJournal(0);
    } catch (e) {
      setCurrent(previous);
      Alert.alert(t(lang, 'portion'), t(lang, 'portionSaveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (meal) => {
    setDetailState('loading');
    setDetail(null);
    try {
      const res = await api.meal(meal.id);
      const normalized = normalizeMealDetail(res);
      if (!normalized) throw new Error('empty meal');
      setDetail(normalized);
      setDetailMultiplier(normalized.ai ? normalized.ai.portionMultiplier || 1 : 1);
      setEditDesc(normalized.description || '');
      setDetailState('ready');
    } catch (e) {
      setDetailState('error');
    }
  };

  const saveDescription = async () => {
    if (!detail || detail.id == null) return;
    setEditBusy(true);
    try {
      await api.updateMeal(detail.id, { description: editDesc.trim() });
      setDetail((d) => (d ? { ...d, description: editDesc.trim() } : d));
      Alert.alert(t(lang, 'mealJournal'), t(lang, 'descriptionSaved'));
      loadJournal(0);
    } catch (e) {
      Alert.alert(t(lang, 'editDescription'), t(lang, 'descriptionSaveFailed'));
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = () => {
    if (!detail || detail.id == null) return;
    Alert.alert(t(lang, 'deleteMealTitle'), t(lang, 'deleteMealBody'), [
      { text: t(lang, 'cancel'), style: 'cancel' },
      {
        text: t(lang, 'delete'), style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteMeal(detail.id);
            if (scanResult && String(scanResult.savedMealId) === String(detail.id)) {
              setScanResult(null);
              setScanState(asset ? 'ready' : 'idle');
            }
            setDetail(null);
            setDetailState('idle');
            Alert.alert(t(lang, 'mealJournal'), t(lang, 'mealDeleted'));
            loadJournal(0);
          } catch (e) {
            Alert.alert(t(lang, 'deleteMeal'), t(lang, 'deleteFailed'));
          }
        },
      },
    ]);
  };

  const shownTotals = scanResult ? scaleTotals(scanResult.totals, multiplier) : null;
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Header ctx={ctx} title={t(lang, 'food') + ' & ' + t(lang, 'water')} subtitle={t(lang, 'foodScanSubtitle')} />
      <SyncBanner ctx={ctx} />
      <FadeSlide><WaterCard ctx={ctx} /></FadeSlide>

      <FadeSlide delay={80} style={{ marginTop: 16 }}>
        <Text style={[styles.cardTitle, { fontSize: 19, marginBottom: 10 }]}>{t(lang, 'aiFoodScan')}</Text>
        <View style={{ borderRadius: 26, overflow: 'hidden', height: 220 }}>
          <Image source={{ uri: asset ? asset.uri : PHOTOS.biryani }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={['transparent', 'rgba(6,32,27,0.85)']} style={StyleSheet.absoluteFill} />
          {scanState === 'scanning' ? (
            <Animated.View style={[styles.scanline, { transform: [{ translateY: scanAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 165] }) }] }]} />
          ) : null}
          <View style={styles.photoBadge}>
            <Text style={styles.photoBadgeText}>
              {scanState === 'scanning' ? t(lang, 'aiScanningBadge')
                : scanState === 'done' ? t(lang, 'aiEstimateBadge')
                  : asset ? t(lang, 'yourPhotoBadge') : t(lang, 'aiScanBadge')}
            </Text>
          </View>
          <View style={{ position: 'absolute', left: 18, right: 18, bottom: 16 }}>
            <Text style={styles.photoTitle}>{scanState === 'done' && scanResult ? scanResult.mealName : t(lang, 'aiFoodScan')}</Text>
            <Text style={styles.photoSub}>
              {scanState === 'scanning' ? t(lang, 'scanningSub')
                : scanState === 'done' && shownTotals
                  ? '~' + shownTotals.kcal + ' kcal · ' + formatMacro(shownTotals.protein, 'g') + ' ' + t(lang, 'protein').toLowerCase() +
                    ' · ' + formatMacro(shownTotals.carbs, 'g') + ' ' + t(lang, 'carbs').toLowerCase() +
                    ' · ' + formatMacro(shownTotals.fat, 'g') + ' ' + t(lang, 'fat').toLowerCase()
                  : t(lang, 'foodScanSubtitle')}
            </Text>
          </View>
        </View>

        <Text style={[styles.mutedSmall, { marginTop: 12, fontFamily: BODY_B, color: INK }]}>{t(lang, 'describeOptional')}</Text>
        <TextInput value={description} onChangeText={setDescription} placeholder={t(lang, 'describePlaceholder')}
          placeholderTextColor={MUTED} style={[styles.input, { marginTop: 8 }]} multiline />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <PillButton label={t(lang, 'capturePhoto')} icon="camera-outline" colors={[AMBER, ORANGE]} onPress={() => pickPhoto(true)} style={{ flex: 1 }} />
          <PillButton label={t(lang, 'uploadPhoto')} icon="images-outline" colors={[VIOLET, '#6d5df0']} onPress={() => pickPhoto(false)} style={{ flex: 1 }} />
        </View>
        <PillButton
          label={scanState === 'scanning' ? t(lang, 'scanning') : scanState === 'done' ? t(lang, 'scanAgain') : t(lang, 'scanMeal')}
          icon="scan-outline" disabled={!asset || scanState === 'scanning'}
          onPress={scanState === 'done' ? () => { setAsset(null); setScanResult(null); setDescription(''); setScanState('idle'); } : runScan}
          style={{ marginTop: 10 }} />
        {scanState === 'scanning' ? <ActivityIndicator color={TEAL} size="large" style={{ marginTop: 14 }} /> : null}
        {scanState === 'error' ? (
          <View style={[styles.banner, styles.bannerAmber, { marginTop: 12, marginBottom: 0 }]}>
            <Ionicons name="cloud-offline-outline" size={18} color={INK} />
            <Text style={styles.bannerText}>{scanError || t(lang, 'scanFailed')}</Text>
            {asset && asset.base64 ? (
              <Pressable onPress={runScan}><Text style={styles.bannerAction}>{t(lang, 'retry')}</Text></Pressable>
            ) : null}
          </View>
        ) : null}
        {!signedIn ? (
          <Text style={[styles.mutedSmall, { marginTop: 10 }]}>{t(lang, 'scanSignInBody')}</Text>
        ) : null}
        <Text style={[styles.mutedSmall, { marginTop: 8 }]}>{t(lang, 'scanPrivacy')}</Text>

        {scanState === 'done' && scanResult ? (
          <ScanResultView ctx={ctx} result={scanResult} photoUri={asset ? asset.uri : null}
            multiplier={multiplier} portionBusy={portionBusy} saved={scanResult.savedMealId != null}
            onPortion={(m) => changePortion(m, scanResult.savedMealId, multiplier, setMultiplier, setPortionBusy)} />
        ) : null}
      </FadeSlide>

      <FadeSlide delay={130} style={{ marginTop: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.cardTitle, { fontSize: 19 }]}>{t(lang, 'mealJournal')}</Text>
          {journalState === 'ready' ? (
            <Text style={[styles.mutedSmall, { fontFamily: BODY_XB, color: TEAL }]}>
              {fmt(t(lang, 'journalToday'), { count: journal.todayCount, kcal: journal.todayKcal.toLocaleString() })}
            </Text>
          ) : null}
        </View>

        {journalState === 'loading' ? <ActivityIndicator color={TEAL} style={{ marginTop: 18 }} /> : null}
        {journalState === 'signedOut' ? (
          <Glass style={{ padding: 16, marginTop: 12 }}>
            <Text style={styles.mutedSmall}>{t(lang, 'journalSignIn')}</Text>
          </Glass>
        ) : null}
        {journalState === 'error' ? (
          <View style={[styles.banner, styles.bannerAmber, { marginTop: 12, marginBottom: 0 }]}>
            <Ionicons name="cloud-offline-outline" size={18} color={INK} />
            <Text style={styles.bannerText}>{t(lang, 'journalFailed')}</Text>
            <Pressable onPress={() => loadJournal(0)}><Text style={styles.bannerAction}>{t(lang, 'retry')}</Text></Pressable>
          </View>
        ) : null}
        {journalState === 'ready' && journal.meals.length === 0 ? (
          <Glass style={{ padding: 16, marginTop: 12 }}>
            <Text style={styles.mutedSmall}>{t(lang, 'journalEmpty')}</Text>
          </Glass>
        ) : null}
        {journalState === 'ready' && journal.meals.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 12, rowGap: 12 }}>
            {journal.meals.map((meal) => (
              <Pressable key={String(meal.id)} onPress={() => openDetail(meal)} style={styles.journalCard}>
                {meal.thumbDataUrl ? (
                  <Image source={{ uri: meal.thumbDataUrl }} style={styles.journalThumb} resizeMode="cover" />
                ) : (
                  <LinearGradient colors={[TEAL, EMERALD]} style={[styles.journalThumb, { alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="restaurant" size={34} color="rgba(255,255,255,0.9)" />
                  </LinearGradient>
                )}
                <View style={{ padding: 11 }}>
                  <Text numberOfLines={2} style={{ fontFamily: BODY_XB, fontSize: 13.5, color: INK, lineHeight: 17 }}>{meal.mealName}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
                    <Text style={{ fontFamily: BODY_XB, fontSize: 13, color: TEAL, flex: 1 }}>~{meal.kcal.toLocaleString()} kcal</Text>
                    {meal.healthScore != null ? (
                      <View style={{ backgroundColor: 'rgba(16,185,129,0.16)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                        <Text style={{ fontFamily: BODY_XB, fontSize: 11, color: TEAL }}>{meal.healthScore}</Text>
                      </View>
                    ) : null}
                  </View>
                  {mealDateLabel(meal.createdAt) ? (
                    <Text style={[styles.mutedSmall, { marginTop: 4, fontSize: 11 }]}>{mealDateLabel(meal.createdAt)}</Text>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
        {journalState === 'ready' && journal.meals.length < journal.total ? (
          <PillButton label={t(lang, 'loadMore')} icon="chevron-down" disabled={journalBusy}
            onPress={() => loadJournal(journal.meals.length)} style={{ marginTop: 14 }} />
        ) : null}

        {detailState === 'loading' ? <ActivityIndicator color={TEAL} style={{ marginTop: 18 }} /> : null}
        {detailState === 'error' ? (
          <View style={[styles.banner, styles.bannerAmber, { marginTop: 12, marginBottom: 0 }]}>
            <Ionicons name="cloud-offline-outline" size={18} color={INK} />
            <Text style={styles.bannerText}>{t(lang, 'detailFailed')}</Text>
            <Pressable onPress={() => { setDetailState('idle'); }}><Text style={styles.bannerAction}>{t(lang, 'close')}</Text></Pressable>
          </View>
        ) : null}
        {detailState === 'ready' && detail ? (
          <View style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.cardTitle, { fontSize: 17 }]}>{t(lang, 'mealDetail')}</Text>
              <Pressable onPress={() => { setDetail(null); setDetailState('idle'); }} style={styles.iconBtn}>
                <Ionicons name="close" size={19} color={INK} />
              </Pressable>
            </View>
            {detail.ai ? (
              <ScanResultView ctx={ctx} result={detail.ai} photoUri={detail.imageDataUrl}
                multiplier={detailMultiplier} portionBusy={detailPortionBusy} saved
                onPortion={(m) => changePortion(m, detail.id, detailMultiplier, setDetailMultiplier, setDetailPortionBusy)} />
            ) : (
              <Glass strong style={{ padding: 16, marginTop: 12 }}>
                {detail.imageDataUrl ? (
                  <Image source={{ uri: detail.imageDataUrl }} style={{ height: 190, borderRadius: 20, marginBottom: 12 }} resizeMode="cover" />
                ) : null}
                <Text style={styles.bigNumber}>~{detail.totalKcal.toLocaleString()} kcal</Text>
                <Text style={[styles.mutedSmall, { marginTop: 6 }]}>{t(lang, 'estimateDisclaimer')}</Text>
              </Glass>
            )}
            <Glass style={{ padding: 16, marginTop: 12 }}>
              <Text style={[styles.mutedSmall, { fontFamily: BODY_B, color: INK }]}>{t(lang, 'editDescription')}</Text>
              <TextInput value={editDesc} onChangeText={setEditDesc} placeholder={t(lang, 'describePlaceholder')}
                placeholderTextColor={MUTED} style={[styles.input, { marginTop: 8 }]} multiline />
              <PillButton label={t(lang, 'saveDescription')} icon="checkmark" disabled={editBusy}
                onPress={saveDescription} style={{ marginTop: 12 }} />
              <PillButton label={t(lang, 'deleteMeal')} icon="trash-outline" colors={[CORAL, '#e11d48']}
                onPress={confirmDelete} style={{ marginTop: 10 }} />
            </Glass>
          </View>
        ) : null}
      </FadeSlide>

      <FadeSlide delay={180}>
        <Glass style={{ padding: 18, marginTop: 20 }}>
          <Text style={styles.cardTitle}>{t(lang, 'logMeal')}</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder={t(lang, 'searchFoods')}
            placeholderTextColor={MUTED} style={[styles.input, { marginTop: 12 }]} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
            {results.slice(0, 18).map((food) => (
              <Pressable key={food.id || food.name} onPress={() => { setSelected(food); setGrams(food.servingGrams || 200); }}
                style={[styles.foodChip, selected.name === food.name && styles.foodChipActive]}>
                <Text style={[styles.foodChipText, selected.name === food.name && { color: '#fff' }]}>{food.name}</Text>
                <Text style={[styles.foodChipSub, selected.name === food.name && { color: 'rgba(255,255,255,0.85)' }]}>{food.kcal} kcal/100g</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
            <Pressable onPress={() => setGrams(Math.max(20, grams - 20))} style={styles.stepperBtn}><Ionicons name="remove" size={20} color={TEAL} /></Pressable>
            <Text style={[styles.bodyText, { flex: 1, textAlign: 'center', color: INK, fontFamily: BODY_XB, fontSize: 17 }]}>{grams} g</Text>
            <Pressable onPress={() => setGrams(Math.min(1000, grams + 20))} style={styles.stepperBtn}><Ionicons name="add" size={20} color={TEAL} /></Pressable>
          </View>
          <PillButton label={t(lang, 'logMeal') + ' · ' + selected.name + ' · ~' + est.kcal + ' kcal'} icon="restaurant-outline"
            onPress={() => ctx.logFood(selected, grams, est)} style={{ marginTop: 14 }} />
          {ctx.foodLog.length ? (
            <View style={{ marginTop: 16 }}>
              <Text style={styles.cardKicker}>{fmt(t(lang, 'journalToday'), { count: ctx.foodLog.length, kcal: ctx.foodLog.reduce((s, f) => s + (f.kcal || 0), 0) }).toUpperCase()}</Text>
              {ctx.foodLog.map((f, i) => (
                <View key={i} style={styles.listRow}>
                  <Ionicons name="restaurant" size={17} color={EMERALD} />
                  <Text style={[styles.bodyText, { flex: 1, marginLeft: 8, color: INK }]}>{f.name} · {f.grams}g</Text>
                  <Text style={styles.mutedSmall}>~{f.kcal} kcal</Text>
                </View>
              ))}
            </View>
          ) : null}
        </Glass>
      </FadeSlide>

      <FadeSlide delay={220} style={{ marginTop: 16 }}>
        <PhotoCard photo={PHOTOS.salad} title={t(lang, 'balancePlate')} subtitle={t(lang, 'balancePlateSub')} badge={t(lang, 'tip')} />
      </FadeSlide>
    </ScrollView>
  );
}

function CoachScreen({ ctx }) {
  const [input, setInput] = useState('');
  const scrollRef = useRef(null);
  useEffect(() => {
    const id = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(id);
  }, [ctx.coachMessages, ctx.coachTyping]);
  const send = (text) => {
    const msg = (text || input).trim();
    if (!msg) return;
    setInput('');
    ctx.sendCoach(msg);
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingHorizontal: 20, paddingTop: 54 }}>
        <Header ctx={ctx} title={t(ctx.lang, 'coach')} subtitle="Your daily health companion" />
        <SyncBanner ctx={ctx} />
      </View>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        {ctx.coachMessages.map((m, i) => (
          <FadeSlide key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '86%', marginBottom: 10 }}>
            {m.role === 'user' ? (
              <LinearGradient colors={[TEAL, EMERALD]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bubbleUser}>
                <Text style={{ fontFamily: BODY, color: '#fff', fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
              </LinearGradient>
            ) : (
              <Glass strong style={styles.bubbleCoach}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                  <Ionicons name="sparkles" size={15} color={VIOLET} />
                  <Text style={{ fontFamily: BODY_XB, color: INK, fontSize: 12, marginLeft: 5 }}>VitalHive AI{m.offline ? ' · offline rules' : m.source === 'rules' ? ' · smart rules' : m.source === 'gemini' ? ' · Gemini' : ''}</Text>
                </View>
                <Text style={{ fontFamily: BODY, color: INK, fontSize: 15, lineHeight: 22 }}>{m.text}</Text>
              </Glass>
            )}
          </FadeSlide>
        ))}
        {ctx.coachTyping ? (
          <Glass strong style={[styles.bubbleCoach, { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
            <ActivityIndicator size="small" color={TEAL} />
            <Text style={styles.bodyText}>Thinking…</Text>
          </Glass>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          {ctx.coachSuggestions.map((s) => (
            <Pressable key={s} onPress={() => send(s)} style={styles.chip}>
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.mutedSmall, { marginTop: 14 }]}>{t(ctx.lang, 'disclaimer')} AI features send your health context (not your name or email) to Google Gemini; on the free tier, prompts may be used to improve Google's products.</Text>
      </ScrollView>
      <View style={styles.coachInputRow}>
        <TextInput value={input} onChangeText={setInput} placeholder="Ask about sleep, food, workouts…"
          placeholderTextColor={MUTED} style={[styles.input, { flex: 1 }]} returnKeyType="send" onSubmitEditing={() => send()} />
        <Pressable onPress={() => send()}>
          <LinearGradient colors={[VIOLET, '#6d5df0']} style={styles.sendBtn}>
            <Ionicons name="arrow-up" size={22} color="#fff" />
          </LinearGradient>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function SleepScreen({ ctx }) {
  const { today, goals, lang } = ctx;
  const [hours, setHours] = useState(today.sleepMinutes ? today.sleepMinutes / 60 : 7);
  const [breathing, setBreathing] = useState(false);
  const [cycles, setCycles] = useState(0);
  const orb = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!breathing) { orb.setValue(0); return undefined; }
    let alive = true;
    const cycle = () => {
      if (!alive) return;
      Animated.sequence([
        Animated.timing(orb, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.delay(2000),
        Animated.timing(orb, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]).start(({ finished }) => { if (finished && alive) { setCycles((c) => c + 1); cycle(); } });
    };
    cycle();
    return () => { alive = false; orb.stopAnimation(); };
  }, [breathing]);
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <SubHeader ctx={ctx} title={t(lang, 'sleep') + ' & Mind'} subtitle="Rest is training too" />
      <SyncBanner ctx={ctx} />
      <FadeSlide>
        <PhotoCard photo={PHOTOS.sleep} title="Tonight's wind-down" subtitle="Dim lights an hour before bed · phone away 30 minutes before" badge="SLEEP" height={200} />
      </FadeSlide>
      <FadeSlide delay={80}>
        <Glass strong style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>Last night's sleep</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
            <Pressable onPress={() => setHours(Math.max(3, Math.round((hours - 0.5) * 2) / 2))} style={styles.stepperBtn}><Ionicons name="remove" size={20} color={TEAL} /></Pressable>
            <Text style={[styles.bigNumber, { flex: 1, textAlign: 'center' }]}>{Math.floor(hours)}h {Math.round((hours % 1) * 60)}m</Text>
            <Pressable onPress={() => setHours(Math.min(12, Math.round((hours + 0.5) * 2) / 2))} style={styles.stepperBtn}><Ionicons name="add" size={20} color={TEAL} /></Pressable>
          </View>
          <Text style={[styles.mutedSmall, { textAlign: 'center', marginTop: 4 }]}>Goal {(goals.sleepMinutes / 60)}h · logged today: {today.sleepMinutes ? Math.floor(today.sleepMinutes / 60) + 'h ' + (today.sleepMinutes % 60) + 'm' : 'not yet'}</Text>
          <PillButton label="Save sleep" icon="moon-outline" colors={[VIOLET, '#6d5df0']}
            onPress={() => ctx.updateToday({ sleepMinutes: Math.round(hours * 60) })} style={{ marginTop: 14 }} />
        </Glass>
      </FadeSlide>
      <FadeSlide delay={140}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>How is your mood?</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
            {MOODS.map((m) => (
              <Pressable key={m.value} onPress={() => ctx.updateToday({ mood: m.value })}
                style={[styles.moodBtn, today.mood === m.value && { backgroundColor: m.color, borderColor: m.color }]}>
                <Ionicons name={m.icon} size={24} color={today.mood === m.value ? '#fff' : m.color} />
                <Text style={[styles.moodLabel, today.mood === m.value && { color: '#fff' }]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        </Glass>
      </FadeSlide>
      <FadeSlide delay={200}>
        <View style={[styles.nightCard, { marginTop: 16, alignItems: 'center', paddingVertical: 26 }]}>
          <Text style={[styles.cardTitle, { color: '#fff' }]}>Breathing exercise</Text>
          <Text style={{ fontFamily: BODY, color: 'rgba(255,255,255,0.75)', marginTop: 4 }}>In 4 · hold 2 · out 4{cycles ? ' · ' + cycles + ' cycles' : ''}</Text>
          <Animated.View style={{
            marginVertical: 22, width: 130, height: 130, borderRadius: 65,
            transform: [{ scale: orb.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1.12] }) }],
            opacity: orb.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
          }}>
            <LinearGradient colors={[SKY, VIOLET]} style={{ flex: 1, borderRadius: 65, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="leaf-outline" size={40} color="#fff" />
            </LinearGradient>
          </Animated.View>
          <PillButton label={breathing ? 'Stop' : 'Start breathing'} icon={breathing ? 'stop' : 'play'}
            colors={breathing ? [CORAL, '#f43f5e'] : [SKY, '#0284c7']} onPress={() => setBreathing(!breathing)} />
        </View>
      </FadeSlide>
      <FadeSlide delay={260} style={{ marginTop: 16 }}>
        <PhotoCard photo={PHOTOS.meditate} title="Morning meditation" subtitle="8 minutes of calm before the day starts" badge="MIND" onPress={() => ctx.setSub('workouts')} />
      </FadeSlide>
    </ScrollView>
  );
}

function WorkoutsScreen({ ctx }) {
  const [active, setActive] = useState(null);
  if (active) return <WorkoutPlayer ctx={ctx} workout={active} onClose={() => setActive(null)} />;
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <SubHeader ctx={ctx} title={t(ctx.lang, 'workouts')} subtitle="Guided sessions for home and outdoors" />
      <SyncBanner ctx={ctx} />
      {(ctx.today.workouts || []).length ? (
        <Glass strong style={{ padding: 16, marginBottom: 16 }}>
          <Text style={styles.cardKicker}>DONE TODAY</Text>
          {ctx.today.workouts.map((w, i) => (
            <View key={i} style={styles.listRow}>
              <Ionicons name="checkmark-circle" size={19} color={EMERALD} />
              <Text style={[styles.bodyText, { flex: 1, marginLeft: 8, color: INK }]}>{w.type}</Text>
              <Text style={styles.mutedSmall}>{w.minutes} min · ~{w.calories} kcal</Text>
            </View>
          ))}
        </Glass>
      ) : null}
      {WORKOUTS.map((w, i) => (
        <FadeSlide key={w.id} delay={i * 60} style={{ marginBottom: 14 }}>
          <PhotoCard photo={w.photo} title={w.title} subtitle={w.minutes + ' min · ~' + w.kcal + ' kcal · ' + w.level}
            badge={w.type.toUpperCase()} height={180} onPress={() => setActive(w)} />
        </FadeSlide>
      ))}
    </ScrollView>
  );
}

function WorkoutPlayer({ ctx, workout, onClose }) {
  const totalSec = workout.minutes * 60;
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setElapsed((e) => Math.min(totalSec, e + 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => { if (elapsed >= totalSec && totalSec > 0) { setRunning(false); setDone(true); } }, [elapsed]);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const finish = () => {
    const minutes = Math.max(1, Math.round(elapsed / 60));
    const calories = Math.round((workout.kcal / workout.minutes) * minutes);
    ctx.completeWorkout({ type: workout.type, minutes, calories });
    onClose();
  };
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <SubHeader ctx={ctx} title={workout.title} subtitle={workout.type + ' · ' + workout.level} onBack={onClose} />
      <PhotoCard photo={workout.photo} title={workout.title} subtitle={'~' + workout.kcal + ' kcal · ' + workout.minutes + ' minutes'} height={220} />
      <Glass strong style={{ padding: 20, marginTop: 16, alignItems: 'center' }}>
        <Text style={{ fontFamily: HEAD, fontSize: 54, color: INK }}>{mm}:{ss}</Text>
        <Text style={styles.mutedSmall}>of {workout.minutes}:00</Text>
        <View style={{ alignSelf: 'stretch', marginTop: 14 }}>
          <ProgressBar value={elapsed} target={totalSec} colors={[AMBER, ORANGE]} height={11} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
          {!done ? (
            <PillButton label={running ? 'Pause' : elapsed ? 'Resume' : 'Start'} icon={running ? 'pause' : 'play'}
              colors={[AMBER, ORANGE]} onPress={() => setRunning(!running)} />
          ) : null}
          {elapsed > 20 ? (
            <PillButton label={done ? 'Save workout' : 'Finish & save'} icon="checkmark" onPress={finish} />
          ) : null}
        </View>
        {done ? <Text style={[styles.bodyText, { marginTop: 12, color: TEAL, fontFamily: BODY_B }]}>Session complete — save it to lift your score.</Text> : null}
      </Glass>
      <Glass style={{ padding: 18, marginTop: 16 }}>
        <Text style={styles.cardTitle}>How it goes</Text>
        {workout.steps.map((s, i) => (
          <View key={i} style={{ flexDirection: 'row', marginTop: 12 }}>
            <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
            <Text style={[styles.bodyText, { flex: 1, marginLeft: 10 }]}>{s}</Text>
          </View>
        ))}
        <Text style={[styles.mutedSmall, { marginTop: 14 }]}>Stop if you feel pain or dizziness. This is general fitness guidance, not medical advice.</Text>
      </Glass>
    </ScrollView>
  );
}

function SubHeader({ ctx, title, subtitle, onBack }) {
  return (
    <View style={styles.headerRow}>
      <Pressable onPress={onBack || (() => ctx.setSub(null))} style={styles.iconBtn}>
        <Ionicons name="chevron-back" size={22} color={INK} />
      </Pressable>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.greeting}>{title}</Text>
        {subtitle ? <Text style={styles.greetingSub}>{subtitle}</Text> : null}
      </View>
      <LogoMark size={44} radius={14} />
    </View>
  );
}

function ProfileScreen({ ctx }) {
  const { lang, profile, days } = ctx;
  const [weightInput, setWeightInput] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [medName, setMedName] = useState('');
  const [medTime, setMedTime] = useState('08:00');
  const [medDose, setMedDose] = useState('');
  const [updateState, setUpdateState] = useState(null);
  const weightKeys = lastNDays(14).filter((k) => days[k]?.weightKg);
  const weights = weightKeys.map((k) => days[k].weightKg);
  const minW = weights.length ? Math.min(...weights) - 1 : 0;
  const maxW = weights.length ? Math.max(...weights) + 1 : 1;
  const badgeList = ctx.serverBadges || calcBadges(days, ctx.streakCount);
  const info = updateInfo();
  const checkUpdates = async () => {
    setUpdateState({ status: 'checking', message: 'Checking for updates…' });
    const net = await Network.getNetworkStateAsync().catch(() => null);
    const res = await checkForUpdate(net ? !!net.isConnected : true);
    setUpdateState(res);
  };
  const installUpdate = async () => {
    try {
      setUpdateState({ status: 'downloading', message: 'Downloading update…' });
      await downloadUpdate();
      setUpdateState({ status: 'ready', message: 'Update downloaded. Restart to install.' });
    } catch (e) {
      setUpdateState({ status: 'error', message: 'Download failed: ' + (e.message || e) });
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Header ctx={ctx} title={t(lang, 'progress') + ' & ' + t(lang, 'profile')} subtitle={ctx.user?.local ? 'Offline profile on this phone' : ctx.user?.email || ''} />
      <SyncBanner ctx={ctx} />
      <FadeSlide>
        <Glass strong style={{ padding: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <LinearGradient colors={[AMBER, ORANGE]} style={[styles.avatar, { width: 58, height: 58, borderRadius: 20 }]}>
              <Text style={[styles.avatarText, { fontSize: 24 }]}>{(profile.name || 'V').slice(0, 1).toUpperCase()}</Text>
            </LinearGradient>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={[styles.cardTitle, { fontSize: 19 }]}>{profile.name || 'VitalHive member'}</Text>
              <Text style={styles.mutedSmall}>
                {ctx.streakCount} {t(lang, 'streak')}
                {profile.weightKg && profile.heightCm ? ' · BMI ' + bmi(profile.weightKg, profile.heightCm) : ''}
                {profile.focus?.length ? ' · Focus: ' + profile.focus.join(', ') : ''}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Pressable onPress={() => ctx.setPhase('onboarding')} style={[styles.chip, { flex: 1, alignItems: 'center' }]}>
              <Text style={styles.chipText}>Edit goals</Text>
            </Pressable>
            <Pressable onPress={ctx.flushQueue} style={[styles.chip, { flex: 1, alignItems: 'center' }]}>
              <Text style={styles.chipText}>Sync now{ctx.queue.length ? ' (' + ctx.queue.length + ')' : ''}</Text>
            </Pressable>
          </View>
        </Glass>
      </FadeSlide>

      <FadeSlide delay={70}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>{t(lang, 'weight')}</Text>
          {weights.length >= 2 ? (
            <View style={[styles.chartRow, { height: 120 }]}>
              {weightKeys.map((k) => (
                <View key={k} style={styles.chartCol}>
                  <View style={{ height: 96, justifyContent: 'flex-end' }}>
                    <LinearGradient colors={[VIOLET, '#6d5df0']}
                      style={{ width: 18, height: Math.max(8, ((days[k].weightKg - minW) / (maxW - minW)) * 92), borderRadius: 7 }} />
                  </View>
                  <Text style={styles.chartDay}>{new Date(k + 'T12:00:00').getDate()}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.bodyText, { marginTop: 8 }]}>Log your weight a few times and your trend graph appears here.</Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <TextInput value={weightInput} onChangeText={setWeightInput} keyboardType="decimal-pad" placeholder="Weight in kg"
              placeholderTextColor={MUTED} style={[styles.input, { flex: 1 }]} />
            <PillButton label="Log" icon="scale-outline" colors={[VIOLET, '#6d5df0']} onPress={() => {
              const w = parseFloat(weightInput);
              if (w > 20 && w < 400) ctx.logWeight(w);
            }} />
          </View>
        </Glass>
      </FadeSlide>

      <FadeSlide delay={130}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>Badges</Text>
          <View style={styles.badgeGrid}>
            {badgeList.map((b) => (
              <View key={b.id} style={[styles.badge, !b.earned && { opacity: 0.42 }]}>
                <GradientTile icon={b.icon} colors={b.earned ? [AMBER, ORANGE] : [MUTED, '#8aa79d']} size={44} />
                <Text style={styles.badgeTitle}>{b.title}</Text>
                <Text style={styles.badgeDesc}>{b.desc}</Text>
              </View>
            ))}
          </View>
        </Glass>
      </FadeSlide>

      <FadeSlide delay={190}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>{t(lang, 'medicines')}</Text>
          <Text style={[styles.mutedSmall, { marginTop: 4 }]}>In-app reminder list. Phone notifications are not enabled in this build yet — keep your usual alarm as backup.</Text>
          {ctx.medicines.map((med) => (
            <View key={med.id} style={styles.listRow}>
              <GradientTile icon="medkit-outline" colors={[CORAL, '#f43f5e']} size={38} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.bodyText, { color: INK, fontFamily: BODY_B }]}>{med.name}{med.dose ? ' · ' + med.dose : ''}</Text>
                <Text style={styles.mutedSmall}>{med.time || ''}{med.pendingSync ? ' · waiting to sync' : ''}</Text>
              </View>
              <Pressable onPress={() => ctx.deleteMedicine(med)} hitSlop={8}>
                <Ionicons name="trash-outline" size={20} color={CORAL} />
              </Pressable>
            </View>
          ))}
          <TextInput value={medName} onChangeText={setMedName} placeholder="Medicine name"
            placeholderTextColor={MUTED} style={[styles.input, { marginTop: 14 }]} />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <TextInput value={medTime} onChangeText={setMedTime} placeholder="08:00"
              placeholderTextColor={MUTED} style={[styles.input, { flex: 1 }]} />
            <TextInput value={medDose} onChangeText={setMedDose} placeholder="Dose, e.g. 1 tablet"
              placeholderTextColor={MUTED} style={[styles.input, { flex: 1.4 }]} />
          </View>
          <PillButton label="Add reminder" icon="add" colors={[CORAL, '#f43f5e']} style={{ marginTop: 12 }}
            onPress={() => { if (medName.trim()) { ctx.addMedicine({ name: medName.trim(), time: medTime, dose: medDose.trim() }); setMedName(''); setMedDose(''); } }} />
        </Glass>
      </FadeSlide>

      <FadeSlide delay={250}>
        <Glass style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>{t(lang, 'language')}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            {[['en', 'English'], ['ur', 'اردو']].map(([code, label]) => (
              <Pressable key={code} onPress={() => ctx.setLang(code)}
                style={[styles.chip, { flex: 1, alignItems: 'center' }, lang === code && styles.chipActive]}>
                <Text style={[styles.chipText, lang === code && { color: '#fff' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.cardTitle, { marginTop: 20 }]}>App updates</Text>
          <Text style={[styles.mutedSmall, { marginTop: 4 }]}>
            Version {info.appVersion} · channel {info.channel}{info.enabled ? '' : ' · OTA activates in the installed build'}
          </Text>
          {updateState ? <Text style={[styles.bodyText, { marginTop: 8 }]}>{updateState.message}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PillButton label="Check for updates" icon="refresh" onPress={checkUpdates} style={{ flex: 1 }} />
            {updateState?.status === 'available' ? (
              <PillButton label="Download" icon="download-outline" colors={[AMBER, ORANGE]} onPress={installUpdate} style={{ flex: 1 }} />
            ) : null}
            {updateState?.status === 'ready' ? (
              <PillButton label="Restart" icon="power" colors={[AMBER, ORANGE]} onPress={restartToInstall} style={{ flex: 1 }} />
            ) : null}
          </View>
          <Text style={[styles.mutedSmall, { marginTop: 16 }]}>Server: {API_URL}</Text>
          <Pressable onPress={ctx.signOut} style={{ marginTop: 16 }}>
            <Text style={[styles.linkText, { color: CORAL }]}>{ctx.user?.local ? 'Sign in with an account' : 'Sign out'}</Text>
          </Pressable>
        </Glass>
      </FadeSlide>
      <Text style={[styles.mutedSmall, { marginTop: 18, textAlign: 'center' }]}>{t(lang, 'disclaimer')}</Text>
      <Text style={[styles.mutedSmall, { textAlign: 'center', marginTop: 6 }]}>VitalHive by Syntax Hive</Text>
    </ScrollView>
  );
}

function AuthScreen({ ctx }) {
  const [mode, setMode] = useState('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canOffline, setCanOffline] = useState(false);
  const submit = async () => {
    setError(''); setBusy(true);
    try {
      await ctx.authenticate(mode, { name: name.trim(), email: email.trim(), password });
    } catch (e) {
      if (e instanceof ApiError && e.isDbPending) {
        setError(t(ctx.lang, 'dbPending') + ' No account was created yet — you can continue on this phone and sign up once the connection is live.');
        setCanOffline(true);
      } else if (e instanceof ApiError && e.isOffline) {
        setError('No connection right now. Your data can live on this phone until you are back online — no account is created until the server confirms.');
        setCanOffline(true);
      } else {
        setError(e.message || 'Something went wrong. Please try again.');
      }
    } finally { setBusy(false); }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 22, paddingTop: 64, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <FadeSlide>
        <View style={{ borderRadius: 30, overflow: 'hidden', height: 250 }}>
          <Image source={{ uri: PHOTOS.welcome }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={['transparent', 'rgba(6,32,27,0.88)']} style={StyleSheet.absoluteFill} />
          <View style={{ position: 'absolute', left: 20, right: 20, bottom: 18 }}>
            <LogoMark size={52} radius={16} />
            <Text style={[styles.photoTitle, { fontSize: 30, marginTop: 12 }]}>{t(ctx.lang, 'welcome')}</Text>
            <Text style={styles.photoSub}>{t(ctx.lang, 'tagline')} — steps, water, sleep, food and an AI coach in one place.</Text>
          </View>
        </View>
      </FadeSlide>
      <FadeSlide delay={90}>
        <Glass strong style={{ padding: 20, marginTop: 18 }}>
          <View style={styles.segment}>
            {[['signup', t(ctx.lang, 'createAccount')], ['login', t(ctx.lang, 'signIn')]].map(([m, label]) => (
              <Pressable key={m} onPress={() => { setMode(m); setError(''); }}
                style={[styles.segmentBtn, mode === m && styles.segmentActive]}>
                <Text style={[styles.segmentText, mode === m && { color: '#fff' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {mode === 'signup' ? (
            <TextInput value={name} onChangeText={setName} placeholder={t(ctx.lang, 'name')} autoCapitalize="words"
              placeholderTextColor={MUTED} style={[styles.input, { marginTop: 16 }]} />
          ) : null}
          <TextInput value={email} onChangeText={setEmail} placeholder={t(ctx.lang, 'email')} autoCapitalize="none"
            keyboardType="email-address" placeholderTextColor={MUTED} style={[styles.input, { marginTop: 12 }]} />
          <TextInput value={password} onChangeText={setPassword} placeholder={t(ctx.lang, 'password')} secureTextEntry
            placeholderTextColor={MUTED} style={[styles.input, { marginTop: 12 }]} />
          {error ? (
            <View style={[styles.banner, styles.bannerAmber, { marginTop: 14 }]}>
              <Ionicons name="information-circle-outline" size={18} color={INK} />
              <Text style={styles.bannerText}>{error}</Text>
            </View>
          ) : null}
          <PillButton label={busy ? 'Please wait…' : mode === 'signup' ? t(ctx.lang, 'createAccount') : t(ctx.lang, 'signIn')}
            icon="arrow-forward" disabled={busy || !email.trim() || password.length < 6 || (mode === 'signup' && !name.trim())}
            onPress={submit} style={{ marginTop: 16 }} />
          {canOffline ? (
            <Pressable onPress={() => ctx.continueOffline(name.trim())} style={{ marginTop: 14, alignItems: 'center' }}>
              <Text style={styles.linkText}>Continue offline on this phone</Text>
            </Pressable>
          ) : null}
          <Text style={[styles.mutedSmall, { marginTop: 16, textAlign: 'center' }]}>{t(ctx.lang, 'disclaimer')}</Text>
        </Glass>
      </FadeSlide>
    </ScrollView>
  );
}

const FOCUS_OPTIONS = [
  { id: 'steps', label: 'Move more', icon: 'footsteps', colors: [EMERALD, TEAL] },
  { id: 'weight', label: 'Healthy weight', icon: 'scale-outline', colors: [VIOLET, '#6d5df0'] },
  { id: 'sleep', label: 'Sleep better', icon: 'moon', colors: [SKY, '#0284c7'] },
  { id: 'food', label: 'Eat balanced', icon: 'restaurant-outline', colors: [AMBER, ORANGE] },
  { id: 'water', label: 'Stay hydrated', icon: 'water', colors: ['#22d3ee', '#0891b2'] },
  { id: 'calm', label: 'Less stress', icon: 'leaf-outline', colors: [CORAL, '#f43f5e'] },
];

function OnboardingScreen({ ctx }) {
  const [focus, setFocus] = useState(ctx.profile.focus || []);
  const [stepsGoal, setStepsGoal] = useState(ctx.goals.steps || 10000);
  const [sleepGoal, setSleepGoal] = useState(ctx.goals.sleepMinutes || 480);
  const [heightCm, setHeightCm] = useState(ctx.profile.heightCm ? String(ctx.profile.heightCm) : '');
  const [weightKg, setWeightKg] = useState(ctx.profile.weightKg ? String(ctx.profile.weightKg) : '');
  const toggle = (id) => setFocus((f) => (f.includes(id) ? f.filter((x) => x !== id) : f.concat(id)));
  const save = () => {
    const w = parseFloat(weightKg) || null;
    ctx.saveOnboarding({
      focus,
      heightCm: parseFloat(heightCm) || null,
      weightKg: w,
      goals: { steps: stepsGoal, sleepMinutes: sleepGoal, waterMl: waterGoalMl(w), activeMinutes: 30 },
    });
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 22, paddingTop: 60, paddingBottom: 44 }} showsVerticalScrollIndicator={false}>
      <FadeSlide>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <LogoMark size={52} radius={16} />
          <View style={{ marginLeft: 14, flex: 1 }}>
            <Text style={styles.greeting}>Welcome & Goals</Text>
            <Text style={styles.greetingSub}>Two minutes now, a healthier routine every day.</Text>
          </View>
        </View>
      </FadeSlide>
      <FadeSlide delay={70}>
        <PhotoCard photo={PHOTOS.forest} title="Small steps, daily" subtitle="VitalHive turns your goals into missions you can actually finish" height={170} />
      </FadeSlide>
      <FadeSlide delay={130}>
        <Glass strong style={{ padding: 18, marginTop: 16 }}>
          <Text style={styles.cardTitle}>What matters most?</Text>
          <View style={styles.focusGrid}>
            {FOCUS_OPTIONS.map((opt) => {
              const active = focus.includes(opt.id);
              return (
                <Pressable key={opt.id} onPress={() => toggle(opt.id)} style={[styles.focusChip, active && styles.focusChipActive]}>
                  <GradientTile icon={opt.icon} colors={opt.colors} size={38} />
                  <Text style={[styles.focusLabel, active && { color: TEAL }]}>{opt.label}</Text>
                  {active ? <Ionicons name="checkmark-circle" size={18} color={EMERALD} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.cardTitle, { marginTop: 20 }]}>Daily step goal</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {[6000, 8000, 10000, 12000].map((n) => (
              <Pressable key={n} onPress={() => setStepsGoal(n)} style={[styles.chip, { flex: 1, alignItems: 'center' }, stepsGoal === n && styles.chipActive]}>
                <Text style={[styles.chipText, stepsGoal === n && { color: '#fff' }]}>{n / 1000}k</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.cardTitle, { marginTop: 20 }]}>Sleep goal</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {[420, 480, 540].map((n) => (
              <Pressable key={n} onPress={() => setSleepGoal(n)} style={[styles.chip, { flex: 1, alignItems: 'center' }, sleepGoal === n && styles.chipActive]}>
                <Text style={[styles.chipText, sleepGoal === n && { color: '#fff' }]}>{n / 60} hours</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <TextInput value={heightCm} onChangeText={setHeightCm} keyboardType="decimal-pad" placeholder="Height (cm)"
              placeholderTextColor={MUTED} style={[styles.input, { flex: 1 }]} />
            <TextInput value={weightKg} onChangeText={setWeightKg} keyboardType="decimal-pad" placeholder="Weight (kg)"
              placeholderTextColor={MUTED} style={[styles.input, { flex: 1 }]} />
          </View>
          <Text style={[styles.mutedSmall, { marginTop: 8 }]}>Height and weight personalise distance, calories and your water goal. Optional.</Text>
          <PillButton label="Start my VitalHive" icon="rocket-outline" onPress={save} style={{ marginTop: 18 }} />
          {ctx.profile.onboarded ? (
            <Pressable onPress={() => ctx.setPhase('main')} style={{ marginTop: 14, alignItems: 'center' }}>
              <Text style={styles.linkText}>Back without changes</Text>
            </Pressable>
          ) : null}
        </Glass>
      </FadeSlide>
    </ScrollView>
  );
}

function SplashScreen() {
  const scale = useRef(new Animated.Value(0.7)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <LinearGradient colors={[TEAL, EMERALD]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ alignItems: 'center', opacity: fade, transform: [{ scale }] }}>
        <Animated.View style={{
          width: 118, height: 118, borderRadius: 34, backgroundColor: 'rgba(255,255,255,0.16)',
          borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center',
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
        }}>
          <Ionicons name="pulse" size={64} color={LIME} />
        </Animated.View>
        <Text style={{ fontFamily: HEAD, fontSize: 38, color: '#fff', marginTop: 22 }}>VitalHive</Text>
        <Text style={{ fontFamily: BODY, fontSize: 15, color: 'rgba(255,255,255,0.85)', marginTop: 6 }}>Your daily health companion</Text>
      </Animated.View>
    </LinearGradient>
  );
}

function TabBar({ ctx }) {
  const tabs = [
    { id: 'today', icon: 'home', label: t(ctx.lang, 'today') },
    { id: 'activity', icon: 'footsteps', label: t(ctx.lang, 'activity') },
    { id: 'coach', icon: 'sparkles', label: 'AI', center: true },
    { id: 'food', icon: 'restaurant', label: t(ctx.lang, 'food') },
    { id: 'profile', icon: 'person', label: t(ctx.lang, 'profile') },
  ];
  return (
    <View style={styles.tabBarWrap}>
      <View style={styles.tabBar}>
        {tabs.map((tab) => {
          const active = ctx.tab === tab.id && !ctx.sub;
          if (tab.center) {
            return (
              <Pressable key={tab.id} onPress={() => ctx.goTab('coach')} style={styles.centerBtnWrap}>
                <LinearGradient colors={[VIOLET, '#6d5df0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.centerBtn}>
                  <Ionicons name="sparkles" size={27} color="#fff" />
                </LinearGradient>
                <Text style={[styles.tabLabel, { color: VIOLET, fontFamily: BODY_XB }]}>AI Coach</Text>
              </Pressable>
            );
          }
          return (
            <Pressable key={tab.id} onPress={() => ctx.goTab(tab.id)} style={styles.tabBtn}>
              <Ionicons name={active ? tab.icon : tab.icon + '-outline'} size={23} color={active ? TEAL : MUTED} />
              <Text style={[styles.tabLabel, active && { color: TEAL, fontFamily: BODY_XB }]}>{tab.label}</Text>
              {active ? <View style={styles.tabDot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Sora_700Bold, Sora_800ExtraBold, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const [phase, setPhase] = useState('splash');
  const [tab, setTab] = useState('today');
  const [sub, setSub] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState({ name: '', focus: [], heightCm: null, weightKg: null, onboarded: false });
  const [goals, setGoals] = useState({ ...DEFAULT_GOALS });
  const [days, setDays] = useState({});
  const [queue, setQueue] = useState([]);
  const [sync, setSync] = useState({ status: 'idle' });
  const [lang, setLangState] = useState('en');
  const [medicines, setMedicines] = useState([]);
  const [foodLog, setFoodLog] = useState([]);
  const [plan, setPlan] = useState(null);
  const [serverMissions, setServerMissions] = useState(null);
  const [serverBadges, setServerBadges] = useState(null);
  const [coachMessages, setCoachMessages] = useState([]);
  const [coachSuggestions, setCoachSuggestions] = useState(['How much water should I drink?', 'Help me sleep better', 'Is biryani okay today?', 'Motivate me']);
  const [coachTyping, setCoachTyping] = useState(false);
  const [pedometer, setPedometer] = useState({ status: 'checking', sessionSteps: 0, speedKmh: 0, cadence: 0 });
  const [tracking, setTracking] = useState({ state: 'checking', lastSynced: null, syncing: false, backgroundGranted: false });
  const trackingRef = useRef({ lastAttempt: 0, pedSaveSteps: 0, pedSaveAt: 0, pedTimer: null, stepEvents: [] });
  const stateRef = useRef({});
  stateRef.current = { user, days, queue, goals, profile, tracking };
  const todayKey = dateKey(new Date());
  const today = days[todayKey] || emptyDay(todayKey);
  const streakCount = useMemo(() => calcStreak(days), [days]);

  const persist = useCallback((key, value) => { cacheSet(key, value); }, []);
  useEffect(() => { if (phase !== 'splash') persist('days', days); }, [days]);
  useEffect(() => { if (phase !== 'splash') persist('queue', queue); }, [queue]);
  useEffect(() => { if (phase !== 'splash') persist('profile', profile); }, [profile]);
  useEffect(() => { if (phase !== 'splash') persist('goals', goals); }, [goals]);
  useEffect(() => { if (phase !== 'splash') persist('medicines', medicines); }, [medicines]);
  useEffect(() => { if (phase !== 'splash') persist('foodLog', { date: todayKey, items: foodLog }); }, [foodLog]);

  const setLang = (code) => { setLangState(code); persist('lang', code); };

  const applyServerDay = useCallback((serverDay, extra) => {
    if (!serverDay || !serverDay.date) return;
    setDays((prev) => ({ ...prev, [serverDay.date]: mergeDay(prev[serverDay.date] || emptyDay(serverDay.date), serverDay) }));
    if (extra?.missions) setServerMissions(extra.missions);
    if (extra?.badges) setServerBadges(extra.badges);
  }, []);

  const flushQueue = useCallback(async () => {
    const { user: u, queue: q } = stateRef.current;
    if (!q.length) { setSync({ status: u && !u.local ? 'synced' : 'idle' }); return; }
    if (!u || u.local) {
      // No server account yet: check whether the database is even live so the
      // banner tells the truth, but never claim anything synced.
      try {
        const health = await api.health();
        setSync({ status: health.db ? 'offline' : 'dbPending' });
      } catch (e) {
        setSync({ status: e instanceof ApiError && e.isDbPending ? 'dbPending' : 'offline' });
      }
      return;
    }
    setSync({ status: 'syncing' });
    let remaining = q.slice();
    for (const item of q) {
      try {
        if (item.type === 'activity') {
          const res = await api.postActivity(item.payload);
          applyServerDay(res.day || { ...item.payload, healthScore: res.healthScore }, res);
        } else if (item.type === 'food-log') {
          await api.logFood(item.payload);
        } else if (item.type === 'medicine-add') {
          const res = await api.addMedicine(item.payload);
          setMedicines((prev) => prev.map((m) => (m.id === item.payload.id ? { ...(res.medicine || m), pendingSync: false } : m)));
        } else if (item.type === 'medicine-delete') {
          await api.deleteMedicine(item.payload.id);
        } else if (item.type === 'profile') {
          await api.updateProfile(item.payload);
        }
        remaining = dequeue(remaining, item.key);
        setQueue(remaining);
      } catch (e) {
        setQueue(remaining);
        setSync({ status: e instanceof ApiError && e.isDbPending ? 'dbPending' : 'offline' });
        return;
      }
    }
    setSync({ status: 'synced' });
  }, [applyServerDay]);

  const queueAndSync = useCallback((item) => {
    setQueue((prev) => {
      const next = enqueue(prev, item);
      stateRef.current.queue = next;
      return next;
    });
    setTimeout(() => flushQueue(), 350);
  }, [flushQueue]);

  const updateToday = useCallback((patch, opts = {}) => {
    const key = dateKey(new Date());
    setDays((prev) => {
      const current = prev[key] || emptyDay(key);
      const next = { ...current, ...patch, date: key };
      const workoutKcal = (next.workouts || []).reduce((sum, w) => sum + (w.calories || 0), 0);
      if (opts.exact) {
        // Explicit user correction: totals may go down.
        next.distanceKm = stepsToKm(next.steps || 0, stateRef.current.profile.heightCm);
        next.calories = stepsToCalories(next.steps || 0, stateRef.current.profile.weightKg) + workoutKcal;
      } else {
        // Automatic totals never shrink (Health Connect distance/calories may
        // exceed the stride/weight estimates).
        next.distanceKm = Math.max(current.distanceKm || 0, patch.distanceKm || 0,
          stepsToKm(next.steps || 0, stateRef.current.profile.heightCm));
        next.calories = Math.max(current.calories || 0, patch.calories || 0,
          stepsToCalories(next.steps || 0, stateRef.current.profile.weightKg) + workoutKcal);
        next.activeMinutes = Math.max(current.activeMinutes || 0, patch.activeMinutes || 0);
      }
      if (opts.sync !== false) {
        const { healthScore: _ignored, ...rest } = next;
        const payload = opts.source
          ? { ...rest, ...buildActivityPayload(next, opts.source) }
          : rest;
        setTimeout(() => queueAndSync({ key: 'activity:' + key, type: 'activity', payload }), 0);
      }
      return { ...prev, [key]: next };
    });
  }, [queueAndSync]);

  // Small correction only — automatic counting is the normal path.
  const correctSteps = useCallback((total) => {
    updateToday(
      { steps: Math.max(0, Math.round(total)), activeMinutes: estimateActiveMinutes(total) },
      { exact: true, source: 'manual' },
    );
  }, [updateToday]);
  const addSteps = correctSteps; // legacy name kept for any other callers

  // Foreground pedometer delta: update the UI instantly, auto-save debounced
  // (50 steps or 30 s) with tracking_source:"pedometer". When Health Connect
  // is connected its totals merge via max() later, so this never double-counts.
  const applyPedometerDelta = useCallback((delta, speedKmh) => {
    const key = dateKey(new Date());
    const current = stateRef.current.days[key] || emptyDay(key);
    const steps = (current.steps || 0) + delta;
    const ref = trackingRef.current;
    const due = shouldAutoSavePedometer(ref.pedSaveSteps, steps, ref.pedSaveAt, Date.now());
    updateToday({
      steps,
      activeMinutes: Math.max(current.activeMinutes || 0, estimateActiveMinutes(steps)),
      avgSpeedKmh: Math.max(current.avgSpeedKmh || 0, speedKmh || 0),
      maxSpeedKmh: Math.max(current.maxSpeedKmh || 0, speedKmh || 0),
    }, { sync: due, source: 'pedometer' });
    if (due) {
      ref.pedSaveSteps = steps;
      ref.pedSaveAt = Date.now();
      if (ref.pedTimer) { clearTimeout(ref.pedTimer); ref.pedTimer = null; }
    } else if (!ref.pedTimer) {
      ref.pedTimer = setTimeout(() => {
        ref.pedTimer = null;
        const latest = stateRef.current.days[dateKey(new Date())];
        if (latest && (latest.steps || 0) > ref.pedSaveSteps) {
          ref.pedSaveSteps = latest.steps;
          ref.pedSaveAt = Date.now();
          queueAndSync({
            key: 'activity:' + latest.date, type: 'activity',
            payload: { ...latest, ...buildActivityPayload(latest, 'pedometer') },
          });
        }
      }, 30000);
    }
  }, [updateToday, queueAndSync]);

  // Health Connect sync (today + 7-day backfill), merged via max().
  const runTrackingSync = useCallback(async (force) => {
    const ref = trackingRef.current;
    const now = Date.now();
    if (!force && now - ref.lastAttempt < 60000) return null;
    ref.lastAttempt = now;
    setTracking((prev) => ({ ...prev, syncing: true }));
    try {
      const result = await syncHealthConnect({ existingDays: stateRef.current.days });
      if (result.days && Object.keys(result.days).length) {
        setDays((prev) => {
          const next = { ...prev };
          Object.keys(result.days).forEach((date) => {
            next[date] = { ...(next[date] || emptyDay(date)), ...mergeTrackedDay(next[date], result.days[date]) };
          });
          return next;
        });
      }
      // Anything the direct POST could not deliver (offline / no account yet)
      // goes through the existing offline queue instead of being lost.
      if (result.queuedOnly || (result.failures && result.failures.length)) {
        const failedDates = result.queuedOnly
          ? (result.payloads || []).map((pl) => pl.date)
          : result.failures.map((f) => f.date);
        (result.payloads || [])
          .filter((pl) => failedDates.includes(pl.date))
          .forEach((payload) => queueAndSync({ key: 'activity:' + payload.date, type: 'activity', payload }));
      }
      setTracking((prev) => ({
        ...prev,
        state: result.state === 'error' ? prev.state : result.state,
        syncing: false,
        lastSynced: result.lastSynced || prev.lastSynced,
        backgroundGranted: !!(result.status && result.status.backgroundGranted),
      }));
      if (result.state === 'connected') registerBackgroundSync().catch(() => {});
      return result;
    } catch (e) {
      setTracking((prev) => ({ ...prev, syncing: false }));
      return null;
    }
  }, [queueAndSync]);

  const requestTracking = useCallback(async () => {
    setTracking((prev) => ({ ...prev, syncing: true }));
    const status = await requestHealthConnectPermissions().catch(() => ({ state: 'denied' }));
    setTracking((prev) => ({
      ...prev, state: status.state, syncing: false,
      backgroundGranted: !!status.backgroundGranted,
    }));
    if (status.state === 'connected') {
      registerBackgroundSync().catch(() => {});
      trackingRef.current.lastAttempt = 0;
      await runTrackingSync(true);
    }
  }, [runTrackingSync]);

  const addWater = useCallback((ml) => {
    const current = stateRef.current.days[dateKey(new Date())] || emptyDay(dateKey(new Date()));
    updateToday({ waterMl: Math.max(0, (current.waterMl || 0) + ml) });
  }, [updateToday]);

  const completeWorkout = useCallback((workout) => {
    const current = stateRef.current.days[dateKey(new Date())] || emptyDay(dateKey(new Date()));
    updateToday({
      workouts: (current.workouts || []).concat([workout]),
      activeMinutes: (current.activeMinutes || 0) + workout.minutes,
    });
    if (stateRef.current.user && !stateRef.current.user.local) {
      api.event('workout_completed', workout).catch(() => {});
    }
    Alert.alert('Workout saved', workout.type + ' · ' + workout.minutes + ' min added to today.');
  }, [updateToday]);

  const logWeight = useCallback((w) => {
    setProfile((p) => ({ ...p, weightKg: w }));
    updateToday({ weightKg: w });
  }, [updateToday]);

  const logFood = useCallback((food, grams, est) => {
    const entry = { date: dateKey(new Date()), foodId: food.id || undefined, name: food.name, grams, kcal: est.kcal };
    setFoodLog((prev) => prev.concat([{ name: food.name, grams, kcal: est.kcal }]));
    queueAndSync({ key: 'food:' + Date.now(), type: 'food-log', payload: entry });
    Alert.alert('Meal logged', food.name + ' · ~' + est.kcal + ' kcal (estimate).');
  }, [queueAndSync]);

  const addMedicine = useCallback((med) => {
    const local = { ...med, id: 'local-' + Date.now(), pendingSync: true };
    setMedicines((prev) => prev.concat([local]));
    queueAndSync({ key: 'medicine:' + local.id, type: 'medicine-add', payload: local });
  }, [queueAndSync]);

  const deleteMedicine = useCallback((med) => {
    setMedicines((prev) => prev.filter((m) => m.id !== med.id));
    if (!String(med.id).startsWith('local-')) {
      queueAndSync({ key: 'medicine-del:' + med.id, type: 'medicine-delete', payload: { id: med.id } });
    } else {
      setQueue((prev) => dequeue(prev, 'medicine:' + med.id));
    }
  }, [queueAndSync]);

  const fetchRemote = useCallback(async () => {
    try {
      const res = await api.activity(14);
      const list = res.days || res.activity || [];
      if (Array.isArray(list)) {
        setDays((prev) => {
          const next = { ...prev };
          list.forEach((d) => { if (d && d.date) next[d.date] = mergeDay(next[d.date] || emptyDay(d.date), d); });
          return next;
        });
      }
      if (res.missions) setServerMissions(res.missions);
      if (res.badges) setServerBadges(res.badges);
    } catch (e) { /* cached days stay */ }
    try {
      const res = await api.medicines();
      if (Array.isArray(res.medicines)) setMedicines(res.medicines);
    } catch (e) { /* cached medicines stay */ }
    try {
      const hour = new Date().getHours();
      const res = await api.coachPlan(hour >= 17 ? 'evening' : 'morning');
      if (res.plan) setPlan(typeof res.plan === 'string' ? { title: t(lang, 'morningPlan'), items: [res.plan] } : res.plan);
      else if (res.items) setPlan({ title: res.title || t(lang, 'morningPlan'), items: res.items });
    } catch (e) { /* local plan stays */ }
  }, [lang]);

  const authenticate = useCallback(async (mode, { name, email, password }) => {
    const res = mode === 'signup' ? await api.signup(name, email, password) : await api.login(email, password);
    if (!res.token) throw new Error('Server did not return a session. Please try again.');
    await saveToken(res.token);
    setToken(res.token);
    const serverUser = res.user || {};
    const nextUser = { name: serverUser.name || name, email: serverUser.email || email, local: false };
    setUser(nextUser);
    persist('user', nextUser);
    const serverProfile = serverUser.profile || res.profile || {};
    setProfile((p) => {
      const merged = {
        ...p,
        name: serverProfile.name || nextUser.name || p.name,
        focus: serverProfile.focus || p.focus,
        heightCm: serverProfile.heightCm || p.heightCm,
        weightKg: serverProfile.weightKg || p.weightKg,
        onboarded: serverProfile.onboarded != null ? serverProfile.onboarded : p.onboarded,
      };
      persist('profile', merged);
      return merged;
    });
    if (serverProfile.goals) setGoals((g) => ({ ...g, ...serverProfile.goals }));
    api.event('app_open', { platform: 'android' }).catch(() => {});
    await fetchRemote();
    setTimeout(() => flushQueue(), 400);
    setPhase(profile.onboarded || serverProfile.onboarded ? 'main' : 'onboarding');
  }, [fetchRemote, flushQueue, persist, profile.onboarded]);

  const continueOffline = useCallback((name) => {
    const localUser = { name: name || profile.name || 'Friend', email: '', local: true };
    setUser(localUser);
    persist('user', localUser);
    if (name) setProfile((p) => ({ ...p, name }));
    setSync({ status: 'offline' });
    setPhase(profile.onboarded ? 'main' : 'onboarding');
  }, [persist, profile.name, profile.onboarded]);

  const saveOnboarding = useCallback(({ focus, heightCm, weightKg, goals: nextGoals }) => {
    const nextProfile = { ...profile, focus, heightCm, weightKg, onboarded: true };
    setProfile(nextProfile);
    setGoals((g) => ({ ...g, ...nextGoals }));
    queueAndSync({
      key: 'profile', type: 'profile',
      payload: { name: nextProfile.name, focus, heightCm, weightKg, goals: nextGoals, onboarded: true, language: lang },
    });
    if (weightKg) updateToday({ weightKg });
    setPhase('main');
  }, [profile, lang, queueAndSync, updateToday]);

  const signOut = useCallback(async () => {
    await clearToken();
    setToken(null);
    setUser(null);
    persist('user', null);
    setPhase('auth');
    setTab('today'); setSub(null);
  }, [persist]);

  const sendCoach = useCallback(async (message) => {
    setCoachMessages((prev) => prev.concat([{ role: 'user', text: message }]));
    setCoachTyping(true);
    const current = stateRef.current.days[dateKey(new Date())] || emptyDay(dateKey(new Date()));
    try {
      if (!stateRef.current.user || stateRef.current.user.local) throw new ApiError('offline', { status: 0 });
      const res = await api.coachChat(message);
      setCoachMessages((prev) => prev.concat([{ role: 'coach', text: res.reply || '…', source: res.source || null }]));
      if (res.suggestions?.length) setCoachSuggestions(res.suggestions);
    } catch (e) {
      const fallback = coachFallback(message, current, stateRef.current.goals);
      setCoachMessages((prev) => prev.concat([{ role: 'coach', text: fallback.reply, offline: true }]));
      setCoachSuggestions(fallback.suggestions);
    } finally {
      setCoachTyping(false);
    }
  }, []);

  const showEveningReview = useCallback(async () => {
    const current = stateRef.current.days[dateKey(new Date())] || emptyDay(dateKey(new Date()));
    let review = eveningReview(current, stateRef.current.goals);
    if (stateRef.current.user && !stateRef.current.user.local) {
      try {
        const res = await api.coachPlan('evening');
        if (res.review) review = { ...review, ...res.review };
        else if (res.plan?.items) review = { ...review, wins: res.plan.items };
      } catch (e) { /* local review */ }
    }
    Alert.alert(
      'Evening review · Score ' + review.score,
      'Wins:\n• ' + review.wins.join('\n• ') + (review.tomorrow?.length ? '\n\nTomorrow:\n• ' + review.tomorrow.join('\n• ') : ''),
    );
  }, []);

  // Boot: restore cache + session, keep splash briefly for the animation.
  useEffect(() => {
    (async () => {
      const started = Date.now();
      const [cachedUser, cachedProfile, cachedGoals, cachedDays, cachedQueue, cachedMeds, cachedFood, cachedLang, token, cachedTracking] =
        await Promise.all([
          cacheGet('user', null), cacheGet('profile', null), cacheGet('goals', null),
          cacheGet('days', {}), cacheGet('queue', []), cacheGet('medicines', []),
          cacheGet('foodLog', null), cacheGet('lang', 'en'), loadToken(), cacheGet('tracking', null),
        ]);
      if (cachedProfile) setProfile(cachedProfile);
      if (cachedGoals) setGoals({ ...DEFAULT_GOALS, ...cachedGoals });
      if (cachedDays) setDays(cachedDays);
      if (cachedQueue) { setQueue(cachedQueue); stateRef.current.queue = cachedQueue; }
      if (cachedMeds) setMedicines(cachedMeds);
      if (cachedFood && cachedFood.date === dateKey(new Date())) setFoodLog(cachedFood.items || []);
      if (cachedLang) setLangState(cachedLang);
      if (cachedTracking && cachedTracking.lastSynced) {
        setTracking((prev) => ({ ...prev, lastSynced: cachedTracking.lastSynced }));
      }
      let nextPhase = 'auth';
      if (token && cachedUser && !cachedUser.local) {
        setToken(token);
        setUser(cachedUser);
        nextPhase = cachedProfile?.onboarded ? 'main' : 'onboarding';
        api.me().then((res) => {
          if (res.user) setUser((u) => ({ ...u, name: res.user.name || u?.name, email: res.user.email || u?.email }));
        }).catch((e) => {
          if (e instanceof ApiError && e.status === 401) { clearToken(); setToken(null); setUser(null); setPhase('auth'); }
        });
        fetchRemote();
        setTimeout(() => flushQueue(), 600);
      } else if (cachedUser?.local) {
        setUser(cachedUser);
        nextPhase = cachedProfile?.onboarded ? 'main' : 'onboarding';
      }
      const wait = Math.max(0, 1500 - (Date.now() - started));
      setTimeout(() => setPhase(nextPhase), wait);
      launchUpdateCheck().then((status) => {
        if (status === 'available') {
          Alert.alert('Update available', 'A new VitalHive update is ready. Open Profile → App updates to download it.');
        }
      }).catch(() => {});
    })();
  }, []);

  // Automatic tracking on entering the app: check Health Connect (no prompt
  // until the user taps the card), sync if already connected, and register
  // the periodic background sync.
  useEffect(() => {
    if (phase !== 'main') return undefined;
    let cancelled = false;
    (async () => {
      const status = await getHealthConnectStatus().catch(() => ({ state: 'unavailable' }));
      if (cancelled) return;
      setTracking((prev) => ({
        ...prev,
        state: prev.state === 'denied' && status.state === 'permission_needed' ? 'denied' : status.state,
        backgroundGranted: !!status.backgroundGranted,
      }));
      if (status.state === 'connected') {
        registerBackgroundSync().catch(() => {});
        runTrackingSync(false);
      }
    })();
    return () => { cancelled = true; };
  }, [phase, runTrackingSync]);

  // Live foreground pedometer: instant steps + cadence speed while open.
  // Background counting comes from Health Connect (pedometer updates are not
  // delivered while the app is backgrounded on Android).
  useEffect(() => {
    if (phase !== 'main') return undefined;
    let subscription = null;
    let lastWatch = null;
    (async () => {
      try {
        const available = await Pedometer.isAvailableAsync();
        if (!available) { setPedometer({ status: 'unavailable', sessionSteps: 0, speedKmh: 0, cadence: 0 }); return; }
        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm.granted) { setPedometer({ status: 'denied', sessionSteps: 0, speedKmh: 0, cadence: 0 }); return; }
        setPedometer({ status: 'active', sessionSteps: 0, speedKmh: 0, cadence: 0 });
        trackingRef.current.pedSaveSteps =
          (stateRef.current.days[dateKey(new Date())] || {}).steps || 0;
        trackingRef.current.pedSaveAt = Date.now();
        subscription = Pedometer.watchStepCount((result) => {
          if (lastWatch == null) { lastWatch = result.steps; return; }
          const delta = result.steps - lastWatch;
          lastWatch = result.steps;
          if (delta > 0 && delta < 1000) {
            const now = Date.now();
            const ref = trackingRef.current;
            ref.stepEvents = ref.stepEvents.filter((e) => now - e.at < 60000);
            ref.stepEvents.push({ at: now, steps: delta });
            const windowSteps = ref.stepEvents.reduce((sum, e) => sum + e.steps, 0);
            const windowMs = Math.max(10000, now - ref.stepEvents[0].at);
            const cadence = Math.round(windowSteps / (windowMs / 60000));
            const speedKmh = cadenceSpeedKmh(cadence, stateRef.current.profile.heightCm);
            setPedometer((prev) => ({
              ...prev, status: 'active',
              sessionSteps: prev.sessionSteps + delta, cadence, speedKmh,
            }));
            applyPedometerDelta(delta, speedKmh);
          }
        });
      } catch (e) {
        setPedometer({ status: 'unavailable', sessionSteps: 0, speedKmh: 0, cadence: 0 });
      }
    })();
    return () => { if (subscription) subscription.remove(); };
  }, [phase, applyPedometerDelta]);

  useEffect(() => {
    const subApp = AppState.addEventListener('change', (state) => {
      if (state === 'active' && phase === 'main') {
        flushQueue();
        if (stateRef.current.tracking && stateRef.current.tracking.state === 'connected') {
          runTrackingSync(false);
        }
      }
    });
    return () => subApp.remove();
  }, [phase, flushQueue, runTrackingSync]);

  useEffect(() => {
    if (phase === 'main' && coachMessages.length === 0) {
      const first = (profile.name || 'there').split(' ')[0];
      setCoachMessages([{
        role: 'coach',
        text: 'Assalam-o-Alaikum, ' + first + '! I am your VitalHive coach. Your score today is ' +
          healthScore(today, goals) + '. Ask me about water, sleep, food, workouts or weight.',
      }]);
    }
  }, [phase]);

  const ctx = {
    lang, setLang, user, profile, goals, days, today, queue, sync, medicines, foodLog,
    plan, serverMissions, serverBadges, streakCount, pedometer, tracking, tab, sub,
    coachMessages, coachSuggestions, coachTyping,
    setPhase, setSub,
    goTab: (next) => { setTab(next); setSub(null); },
    updateToday, addSteps, correctSteps, addWater, completeWorkout, logWeight, logFood,
    requestTracking, syncTrackingNow: () => runTrackingSync(true),
    addMedicine, deleteMedicine, authenticate, continueOffline, saveOnboarding,
    signOut, sendCoach, showEveningReview, flushQueue,
  };

  if (!fontsLoaded || phase === 'splash') {
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style="light" />
        <SplashScreen />
      </View>
    );
  }

  return (
    <Background>
      <StatusBar style="dark" />
      {phase === 'auth' ? <AuthScreen ctx={ctx} /> : null}
      {phase === 'onboarding' ? <OnboardingScreen ctx={ctx} /> : null}
      {phase === 'main' ? (
        <View style={{ flex: 1 }}>
          {sub === 'sleep' ? <SleepScreen ctx={ctx} />
            : sub === 'workouts' ? <WorkoutsScreen ctx={ctx} />
            : tab === 'today' ? <TodayScreen ctx={ctx} />
            : tab === 'activity' ? <ActivityScreen ctx={ctx} />
            : tab === 'coach' ? <CoachScreen ctx={ctx} />
            : tab === 'food' ? <FoodScreen ctx={ctx} />
            : <ProfileScreen ctx={ctx} />}
          <TabBar ctx={ctx} />
        </View>
      ) : null}
    </Background>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute', width: 240, height: 240, borderRadius: 120 },
  scroll: { paddingHorizontal: 20, paddingTop: 54, paddingBottom: 128 },
  glass: {
    backgroundColor: GLASS, borderRadius: 26, borderWidth: 1, borderColor: GLASS_BORDER,
    shadowColor: TEAL, shadowOpacity: 0.10, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3,
  },
  glassStrong: { backgroundColor: GLASS_STRONG },
  nightCard: {
    backgroundColor: NIGHT, borderRadius: 26, padding: 18,
    shadowColor: NIGHT, shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 5,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  greeting: { fontFamily: HEAD, fontSize: 24, color: INK },
  greetingSub: { fontFamily: BODY, fontSize: 13.5, color: MUTED, marginTop: 2 },
  iconBtn: {
    width: 44, height: 44, borderRadius: 15, backgroundColor: GLASS_STRONG, borderWidth: 1,
    borderColor: GLASS_BORDER, alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },
  bellDot: { position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: CORAL },
  avatar: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: HEAD, fontSize: 18, color: '#fff' },
  autoBadge: {
    backgroundColor: EMERALD, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
  },
  autoBadgeText: { fontFamily: BODY_XB, fontSize: 11, color: '#fff', letterSpacing: 0.6 },
  trackMetric: {
    backgroundColor: 'rgba(255,255,255,0.65)', borderRadius: 16, borderWidth: 1,
    borderColor: GLASS_BORDER, paddingVertical: 10, paddingHorizontal: 12, minWidth: '30%', flexGrow: 1,
  },
  trackMetricValue: { fontFamily: HEAD2, fontSize: 16, color: INK, marginTop: 4 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 18, padding: 12, marginBottom: 14, borderWidth: 1 },
  bannerAmber: { backgroundColor: 'rgba(245,158,11,0.16)', borderColor: 'rgba(245,158,11,0.45)' },
  bannerSky: { backgroundColor: 'rgba(56,189,248,0.16)', borderColor: 'rgba(56,189,248,0.45)' },
  bannerText: { flex: 1, fontFamily: BODY_SB, fontSize: 13, color: INK, lineHeight: 18 },
  bannerAction: { fontFamily: BODY_XB, fontSize: 13, color: TEAL },
  scoreCard: { padding: 18 },
  cardKicker: { fontFamily: BODY_XB, fontSize: 11, letterSpacing: 1.2, color: MUTED },
  cardTitle: { fontFamily: HEAD2, fontSize: 17, color: INK },
  bodyText: { fontFamily: BODY, fontSize: 14.5, color: MUTED, lineHeight: 21 },
  mutedSmall: { fontFamily: BODY, fontSize: 12.5, color: MUTED, lineHeight: 17 },
  linkText: { fontFamily: BODY_XB, fontSize: 14, color: TEAL },
  bigNumber: { fontFamily: HEAD, fontSize: 40, color: INK, lineHeight: 44 },
  streakPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    backgroundColor: 'rgba(249,115,22,0.14)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginVertical: 8,
  },
  streakText: { fontFamily: BODY_XB, fontSize: 13, color: ORANGE },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 16, rowGap: 12 },
  tile: { borderRadius: 19, padding: 15 },
  tileValue: { fontFamily: HEAD2, fontSize: 21, color: INK, marginTop: 10 },
  tileLabel: { fontFamily: BODY_SB, fontSize: 12, color: MUTED, marginTop: 2 },
  photoTitle: { fontFamily: HEAD2, fontSize: 20, color: '#fff' },
  photoSub: { fontFamily: BODY, fontSize: 13.5, color: 'rgba(255,255,255,0.88)', marginTop: 3, lineHeight: 19 },
  photoBadge: {
    position: 'absolute', top: 14, left: 14, backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
  },
  photoBadgeText: { fontFamily: BODY_XB, fontSize: 10.5, letterSpacing: 0.8, color: TEAL },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 16 },
  chartCol: { alignItems: 'center', flex: 1 },
  chartValue: { fontFamily: BODY_B, fontSize: 11, color: MUTED, marginBottom: 5 },
  chartDay: { fontFamily: BODY_B, fontSize: 12, color: MUTED, marginTop: 7 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: 'rgba(11,107,92,0.16)',
    borderRadius: 16, paddingHorizontal: 15, paddingVertical: 13,
    fontFamily: BODY_SB, fontSize: 15, color: INK,
  },
  pillBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 999, paddingHorizontal: 20, paddingVertical: 14,
    shadowColor: TEAL, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  pillBtnText: { fontFamily: BODY_XB, fontSize: 15, color: '#fff' },
  chip: {
    backgroundColor: GLASS_STRONG, borderWidth: 1, borderColor: 'rgba(11,107,92,0.18)',
    borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9,
  },
  chipActive: { backgroundColor: TEAL, borderColor: TEAL },
  chipText: { fontFamily: BODY_B, fontSize: 13.5, color: INK },
  stepperBtn: {
    width: 44, height: 44, borderRadius: 15, backgroundColor: 'rgba(16,185,129,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  waterTank: {
    width: 92, height: 140, borderRadius: 24, overflow: 'hidden',
    backgroundColor: 'rgba(56,189,248,0.12)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.35)',
  },
  waveLine: { position: 'absolute', top: -3, left: -10, right: -10, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  scanline: { position: 'absolute', left: 16, right: 16, height: 3, borderRadius: 2, backgroundColor: LIME, shadowColor: LIME, shadowOpacity: 0.9, shadowRadius: 8 },
  foodChip: {
    backgroundColor: 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: 'rgba(11,107,92,0.16)',
    borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginRight: 9,
  },
  foodChipActive: { backgroundColor: TEAL, borderColor: TEAL },
  foodChipText: { fontFamily: BODY_B, fontSize: 13.5, color: INK },
  foodChipSub: { fontFamily: BODY, fontSize: 11.5, color: MUTED, marginTop: 1 },
  listRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  innerCard: {
    backgroundColor: 'rgba(255,255,255,0.62)', borderRadius: 20, borderWidth: 1,
    borderColor: 'rgba(11,107,92,0.12)', padding: 15,
  },
  scoreBadge: {
    borderRadius: 19, paddingHorizontal: 13, paddingVertical: 9, alignItems: 'center',
    shadowColor: TEAL, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  journalCard: {
    width: '48.5%', backgroundColor: GLASS_STRONG, borderRadius: 21, overflow: 'hidden',
    borderWidth: 1, borderColor: GLASS_BORDER,
    shadowColor: TEAL, shadowOpacity: 0.10, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  journalThumb: { height: 98, width: '100%' },
  bubbleUser: { borderRadius: 22, borderBottomRightRadius: 7, paddingHorizontal: 16, paddingVertical: 12 },
  bubbleCoach: { borderRadius: 22, borderBottomLeftRadius: 7, paddingHorizontal: 16, paddingVertical: 12 },
  coachInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 104, paddingTop: 8 },
  sendBtn: { width: 50, height: 50, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  moodBtn: {
    width: 58, height: 66, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1, borderColor: 'rgba(11,107,92,0.14)', alignItems: 'center', justifyContent: 'center', gap: 3,
  },
  moodLabel: { fontFamily: BODY_B, fontSize: 11.5, color: MUTED },
  stepNum: {
    width: 27, height: 27, borderRadius: 10, backgroundColor: 'rgba(16,185,129,0.16)',
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumText: { fontFamily: BODY_XB, fontSize: 13, color: TEAL },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginTop: 14 },
  badge: {
    width: '31.5%', backgroundColor: 'rgba(255,255,255,0.72)', borderRadius: 19, padding: 12,
    alignItems: 'center', borderWidth: 1, borderColor: 'rgba(11,107,92,0.10)',
  },
  badgeTitle: { fontFamily: BODY_XB, fontSize: 12.5, color: INK, textAlign: 'center', marginTop: 8 },
  badgeDesc: { fontFamily: BODY, fontSize: 10.5, color: MUTED, textAlign: 'center', marginTop: 2, lineHeight: 14 },
  segment: { flexDirection: 'row', backgroundColor: 'rgba(11,107,92,0.10)', borderRadius: 999, padding: 4 },
  segmentBtn: { flex: 1, borderRadius: 999, paddingVertical: 11, alignItems: 'center' },
  segmentActive: { backgroundColor: TEAL },
  segmentText: { fontFamily: BODY_XB, fontSize: 14, color: MUTED },
  focusGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 14 },
  focusChip: {
    width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 9,
    backgroundColor: 'rgba(255,255,255,0.75)', borderWidth: 1.5, borderColor: 'rgba(11,107,92,0.12)',
    borderRadius: 19, padding: 11,
  },
  focusChipActive: { borderColor: EMERALD, backgroundColor: 'rgba(16,185,129,0.12)' },
  focusLabel: { flex: 1, fontFamily: BODY_B, fontSize: 13.5, color: INK },
  tabBarWrap: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  tabBar: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.82)', borderRadius: 30, borderWidth: 1, borderColor: GLASS_BORDER,
    paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12,
    shadowColor: TEAL, shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  tabBtn: { flex: 1, alignItems: 'center', gap: 3, paddingTop: 2 },
  tabLabel: { fontFamily: BODY_B, fontSize: 11, color: MUTED },
  tabDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: EMERALD },
  centerBtnWrap: { flex: 1, alignItems: 'center', gap: 3 },
  centerBtn: {
    width: 58, height: 58, borderRadius: 29, marginTop: -34, alignItems: 'center', justifyContent: 'center',
    borderWidth: 4, borderColor: 'rgba(255,255,255,0.9)',
    shadowColor: VIOLET, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
});
