// @ts-nocheck
// The first run (approved Dec 20): plan one real goal or project, see it on a week, tick it, empty your head, see the day it makes.
// Before sign-in the pages are welcome to ready; after it, pick to paywall. The answers so far go out through onDraft.
import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Image, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ExpoSpeechRecognitionModule as Speech, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { wd } from '@/lib/frostDays';
import { splitCapture } from '@/lib/notes';
import { spreadParts } from '@/lib/onboardSave';
import { ALL, Bits, Box, Bump, D7, Day, DayCell, Header, NOW, OB_BLUE, OB_INK, OB_MUTED, ObCta, ObGlow, ObPop, ObReveal, STILL, Sky, Strike, Sweep, TypeScroll, WK, YourDay, backdrop, dt, fromAt, guess, hb, itemsOn, longDate, num, occurs, ord, obK, readStill, rgba, springNext, summary, td, toAt, useLoop } from './ui';

const SW = Dimensions.get('window').width - 40;
const CTA = '#2468DC';
const BLOCKS = ['#FF7A1A', '#F5B021', '#12B76A', '#2F7BF6', '#A884FF', '#E5527A'];
const TIMES = ['7:00 am', '9:00 am', '12:00 pm', '5:00 pm', '7:00 pm'];
const EXAMPLE = 'call mom, pay rent friday, stretch every day, gift ideas for Sam';
const spring = () => { if (!STILL) springNext(); };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------- what you can pick ---------- */
// tone: the colour as text on white. soft: its tint behind a tag.
const PRESETS = () => [
  { art: 'rest', mode: 'goal', name: 'Feel rested', kind: 'Keep up', color: 2, often: 7, tone: '#7446E0', soft: '#EEE7FD' },
  { art: 'strong', mode: 'goal', name: 'Get stronger', kind: 'Keep up', color: 3, often: 4, tone: '#087A49', soft: '#DDF5EA' },
  { art: 'save', mode: 'goal', name: 'Save $1,000', kind: 'Number', color: 6, start: 0, target: 1000, unit: '$', by: dt(NOW + 83), tone: '#946200', soft: '#FFF1D2', tile: '#F5B021' },
  { art: 'read', mode: 'goal', name: 'Read more', kind: 'Keep up', color: 4, often: 7, tone: '#0A7282', soft: '#DDF4F7' },
  { art: 'trip', mode: 'project', name: 'Plan a trip', kind: 'Finish', color: 1, by: dt(NOW + 52), tone: '#B04503', soft: '#FFEBDD', tile: '#C94F08' },
  { art: 'race', mode: 'project', name: 'Run a marathon', kind: 'Finish', color: 4, by: dt(NOW + 100), tone: '#0A7282', soft: '#DDF4F7' },
  { art: 'side', mode: 'project', name: 'Start a business', kind: 'Finish', color: 0, by: dt(NOW + 23), tone: '#1F5FCC', soft: '#E3EDFE' },
  { art: 'room', mode: 'project', name: 'Redo my room', kind: 'Finish', color: 5, by: dt(NOW + 19), tone: '#BF3127', soft: '#FDE6E4' },
];
// Your own goal: its kind is guessed from the name, like New goal does. A goal is never a Finish, a project always is.
function ownGoal(name, mode) {
  const g = guess(name), kind = mode === 'project' ? 'Finish' : g.kind === 'Number' ? 'Number' : 'Keep up';
  return { own: true, mode, name, kind, color: 0, tone: '#1F5FCC', soft: '#E3EDFE',
    ...(kind === 'Number' ? { start: 0, target: +g.target || 100, unit: g.unit } : kind === 'Keep up' ? { often: 7 } : {}) };
}

/* ---------- saying when ---------- */
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayName = (n) => (n === NOW ? 'today' : n === NOW + 1 ? 'tomorrow' : n < NOW + 7 ? FULL[wd(n)] : longDate(dt(n)));
const monthly = (s) => s.type === 'habit' && s.every === 'month';
const whenSay = (s) => `${s.type === 'todo' ? `Once, ${dayName(s.date)}`
  : monthly(s) ? `Monthly on the ${ord(s.dom)}`
  : `Repeats ${s.days.every(Boolean) ? 'every day' : s.days.filter(Boolean).length === 1 ? `every ${FULL[s.days.findIndex(Boolean)]}` : DAY.filter((_, i) => s.days[i]).join(', ')}`}, ${s.when === 'Anytime' ? 'any time' : s.at}`;
const AHEAD = Array.from({ length: 63 }, (_, d) => d); // far enough for the 31st, or the last day, to come round
const onDate = (s, n) => ({ ...s, date: n, days: n >= WK && n < WK + 7 ? D7(n - WK) : D7() });

/* ---------- the brain dump, sorted on the phone ---------- */
// ponytail: keyword sort. The real app sorts with AI; this one has to work before there is an account.
const MATCH = [[/\brun|walk|gym|workout|lift|stretch|swim/, 'Get stronger'], [/sleep|\bbed\b|rest|nap/, 'Feel rested'], [/read|book/, 'Read more'], [/sav(e|ing)|money|budget/, 'Save $1,000'], [/launch|ship|website|project/, 'Start a business'], [/race|marathon|\brun|shoes/, 'Run a marathon'], [/trip|flight|hotel|pack|passport/, 'Plan a trip'], [/room|paint|tidy|clean/, 'Redo my room']];
const PER_WEEK = { 2: D7(1, 3), 3: D7(1, 3, 5), 4: D7(0, 1, 3, 5), 5: D7(0, 1, 2, 3, 4) };
function sortDump(text, goal) {
  const days = { today: NOW, tomorrow: NOW + 1, ...Object.fromEntries(FULL.map((d, i) => [d.toLowerCase(), NOW + ((i - wd(NOW) + 7) % 7)])) };
  return text.split(/,|\n|[.!?](?=\s|$)|\band\b/i).map((x) => x.trim().replace(/^(also |then )?(i (also )?(need|have|want) to |i should |remind me to )/i, '')).filter(Boolean).slice(0, 8).map((raw, i) => {
    const low = raw.toLowerCase();
    const day = Object.keys(days).find((d) => new RegExp(`\\b${d}\\b`).test(low));
    const times = low.match(/\b(\d|two|three|four|five) times a week\b/);
    const month = /\b(every|each|a|per) month\b|\bmonthly\b/.test(low), dom = +(low.match(/\b(\d{1,2})(st|nd|rd|th)\b/)?.[1] ?? 1);
    const type = /\bideas?\b|\blist\b|someday|thoughts/.test(low) ? 'note' : times || month || /every ?day|daily|each (day|morning|night)|before bed|\brun\b|running|walk|meditat|journal|stretch|\bread\b/.test(low) ? 'habit' : 'todo';
    let name = raw.replace(/\b(\d|two|three|four|five) times a week\b|\bevery ?day\b|\bdaily\b|\bagain\b/gi, '');
    if (month) name = name.replace(/\s*\b(every|each) month\b|\s*\bmonthly\b|\s*\b(on )?the \d{1,2}(st|nd|rd|th)\b/gi, '');
    if (day && type !== 'note') name = name.replace(new RegExp(`\\s*\\b(on )?${day}\\b`, 'i'), '');
    name = cap(name.replace(/\s+/g, ' ').trim()) || cap(raw);
    const mine = type !== 'note' && goal && (MATCH.some(([re, n]) => n === goal.name && re.test(low)) || (goal.own && low.includes(goal.name.toLowerCase().split(' ')[0])));
    const n = times ? ({ two: 2, three: 3, four: 4, five: 5 }[times[1]] || +times[1]) : 7;
    const step = type === 'habit' && month ? { ...hb(`dump-${i}`, name, ALL, '7:00 pm'), when: 'Anytime', every: 'month', dom: dom >= 1 && dom <= 31 ? dom : 1 }
      : type === 'habit' ? hb(`dump-${i}`, name, PER_WEEK[n] || ALL, /bed|read/.test(low) ? '9:30 pm' : /run|walk|gym|workout/.test(low) ? '6:00 pm' : '7:00 pm')
      : type === 'todo' ? { ...td(days[day] ?? NOW, name), id: `dump-${i}`, when: 'Anytime' } : null;
    const where = type === 'note' ? 'In Notes' : type === 'todo' ? cap(dayName(step.date)) : summary(step).split(', at')[0];
    return { i, type, name, raw, mine: !!mine, step, where: mine ? `${where}, in ${goal.name}` : where };
  });
}
const TAG = { todo: ['To-do', '#1F5FCC', '#E3EDFE'], habit: ['Habit', '#087A49', '#DDF5EA'], note: ['Note', '#7446E0', '#EEE7FD'] };

/* ---------- small pieces ---------- */
const Two = ({ opts, val, set, ink = CTA, style = null }) => (
  <View style={[s0.seg, style]}>
    {opts.map(([v, label]) => (
      <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: val === v }} onPress={() => set(v)} style={[s0.segItem, val === v && { backgroundColor: '#FFFFFF' }]}><Text style={[s0.tagText, { fontSize: 14.5, color: val === v ? ink : OB_MUTED }]}>{label}</Text></Pressable>
    ))}
  </View>
);
const Pop = ({ delay = 0, from = 16, style = null, children = null }) => (STILL ? <View style={style}>{children}</View> : <ObPop delay={delay} from={from} style={style}>{children}</ObPop>);
const ICON = { check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7' };
const Icon = ({ d, color, size = 16, w = 3 }) => <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={ICON[d]} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>;
const Tag = ({ label, ink, soft }) => <View style={[s0.tag, { backgroundColor: soft }]}><Text style={[s0.tagText, { color: ink }]}>{label}</Text></View>;
function Title({ text, sub = null }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={sub ? `${text.replace(/\n/g, ' ')} ${sub}` : text} style={{ marginBottom: 18 }}>
      {STILL ? <Text style={s0.h1}>{text}</Text> : <ObReveal text={text} style={s0.h1} gap={8} />}
      {sub && <Pop delay={STILL ? 0 : 260}><Text style={s0.sub}>{sub}</Text></Pop>}
    </View>
  );
}
function Enter({ dir, children }) {
  const v = useRef(new Animated.Value(STILL ? 1 : 0)).current;
  useEffect(() => { if (!STILL) Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 20, stiffness: 170 }).start(); }, []);
  return <Animated.View style={{ flexGrow: 1, opacity: obK(v, [[0, 0], [1, 1]]), transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dir * 46, 0] }) }] }}>{children}</Animated.View>;
}

/* ---------- the sky behind it ---------- */
function Flake({ j }) {
  const t = useLoop(9000 + ((j * 1370) % 8000), STILL, false);
  const { height } = Dimensions.get('window'), size = 2 + (j % 3), from = ((j * 37) % 100) / 100;
  // each starts partway down, so the sky is never empty
  const at = Animated.modulo(Animated.add(t, from), 1);
  return <Animated.View style={{ position: 'absolute', top: -10, left: `${(j * 61) % 100}%`, width: size, height: size, borderRadius: size, backgroundColor: '#FFFFFF', opacity: obK(at, [[0, 0], [0.1, 0.75], [0.9, 0.5], [1, 0]]), transform: [{ translateY: obK(at, [[0, 0], [1, height + 20]]) }, { translateX: obK(at, [[0, 0], [1, 40]]) }] }} />;
}
const Frost = ({ id, stops }) => (
  <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10">
    <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">{stops.map(([o, a]) => <Stop key={o} offset={o} stopColor="#F4F6FA" stopOpacity={a} />)}</LinearGradient></Defs>
    <Rect width="10" height="10" fill={`url(#${id})`} />
  </Svg>
);
// The paywall's look: clear sky up top, frosting to white. high: frost starts sooner, so dark titles read near the top.
function Backdrop({ high }) {
  const t = useLoop(56000, STILL), v = useRef(new Animated.Value(high ? 1 : 0)).current;
  useEffect(() => { Animated.timing(v, { toValue: high ? 1 : 0, duration: STILL ? 0 : 600, useNativeDriver: true }).start(); }, [high]);
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: obK(t, [[0, 1], [1, 1.1]]) }, { translateX: obK(t, [[0, 0], [1, -8]]) }] }]}>
        <Image source={backdrop} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
      </Animated.View>
      <Frost id="obfrost" stops={[[0, 0], [0.34, 0.08], [0.5, 0.7], [0.66, 0.93], [1, 0.98]]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: v }]}><Frost id="obhigh" stops={[[0, 0.08], [0.14, 0.5], [0.3, 0.68], [0.5, 0.6], [1, 0]]} /></Animated.View>
      <ObGlow color={OB_BLUE} />
      {!STILL && Array.from({ length: 16 }, (_, j) => <Flake key={j} j={j} />)}
    </View>
  );
}
// Progress is a stack being built: one more block for each page.
function Progress({ n }) {
  return (
    <View accessible accessibilityLabel={`Step ${n} of ${BLOCKS.length}`} style={{ flexDirection: 'row', gap: 5 }}>
      {BLOCKS.map((c, j) => (
        <View key={c} style={[s0.prog, { backgroundColor: 'rgba(20,24,34,0.16)' }]}>
          {j < n && (j === n - 1 ? <Pop key={n} delay={250} from={-46}><View style={[s0.prog, { backgroundColor: c }]} /></Pop> : <View style={[s0.prog, { backgroundColor: c }]} />)}
        </View>
      ))}
    </View>
  );
}

/* ---------- the pictures on the tiles, drawn on a 160x96 grid ---------- */
const Bit = ({ style = null, children }) => <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 160, height: 96 }, style]}><Svg width={160} height={96} viewBox="0 0 160 96">{children}</Svg></Animated.View>;
// A shade from one colour to the next, top to bottom (or left to right).
const Shade = ({ id, c, side = false }) => <Defs><LinearGradient id={id} x1="0" y1="0" x2={side ? '1' : '0'} y2={side ? '0' : '1'}>{c.map((x, j) => <Stop key={j} offset={j / (c.length - 1)} stopColor={x} />)}</LinearGradient></Defs>;
const STEEL = ['#F4F7FA', '#AEB9C4', '#E3E9EE', '#7D8995'], IRON = ['#59636F', '#2C343D', '#454F5A', '#171C22'];
const QUAD = (a, b, c) => (k) => [0, 1].map((i) => (1 - k) ** 2 * a[i] + 2 * k * (1 - k) * b[i] + k * k * c[i]);
const CUBIC = (a, b, c, d) => (k) => [0, 1].map((i) => (1 - k) ** 3 * a[i] + 3 * k * (1 - k) ** 2 * b[i] + 3 * k * k * (1 - k) * c[i] + k ** 3 * d[i]);
const TRIP = QUAD([4, 74], [70, 6], [150, 40]);
const RACE = (k) => (k < 0.6 ? CUBIC([32, 72], [48, 40], [66, 84], [84, 54])(k / 0.6) : CUBIC([84, 54], [96, 34], [108, 44], [122, 28])((k - 0.6) / 0.4));
// Along a path and a short rest at the end, as straight bits the native driver can run.
const along = (t, at, axis) => obK(t, [...Array.from({ length: 13 }, (_, j) => [(j / 12) * 0.85, at(j / 12)[axis]]), [1, at(1)[axis]]]);
function Art({ id }) {
  const sway = useLoop(id === 'strong' || id === 'side' ? 3000 : 6000, STILL), run = useLoop(id === 'save' ? 3600 : 3400, STILL, false), flick = useLoop(440, STILL);
  const lift = { transform: [{ translateY: STILL ? 0 : obK(sway, [[0, 10], [1, -6]]) }] };
  const t = STILL ? new Animated.Value(0.8) : run;
  if (id === 'rest') return (<>
    <Bit style={{ opacity: STILL ? 1 : obK(sway, [[0, 0.25], [1, 1]]) }}><Circle cx={124} cy={20} r={2.2} fill="#fff" /><Circle cx={30} cy={48} r={1.6} fill="#fff" /><Circle cx={46} cy={14} r={1.4} fill="#fff" /></Bit>
    <Bit style={{ opacity: STILL ? 1 : obK(sway, [[0, 1], [1, 0.3]]) }}><Circle cx={28} cy={22} r={2.2} fill="#fff" /><Circle cx={138} cy={46} r={1.8} fill="#fff" /><Circle cx={112} cy={8} r={1.4} fill="#fff" /></Bit>
    <Bit><Defs><RadialGradient id="aglow"><Stop offset="0.5" stopColor="#FFF3C4" stopOpacity={0.5} /><Stop offset="1" stopColor="#FFF3C4" stopOpacity={0} /></RadialGradient><RadialGradient id="amoon" cx="36%" cy="30%" r="78%"><Stop offset="0" stopColor="#FFFDF2" /><Stop offset="0.55" stopColor="#F3E6BE" /><Stop offset="1" stopColor="#B79A63" /></RadialGradient></Defs>
      <Circle cx={80} cy={42} r={48} fill="url(#aglow)" /><Circle cx={80} cy={42} r={29} fill="url(#amoon)" />
      <G fill="#C9B27E" opacity={0.5}><Circle cx={70} cy={32} r={5.5} /><Circle cx={90} cy={46} r={7.5} /><Circle cx={72} cy={54} r={4} /><Circle cx={88} cy={26} r={3} /><Circle cx={60} cy={44} r={2.5} /></G></Bit>
    <Bit style={{ transform: [{ translateX: STILL ? 0 : obK(sway, [[0, -9], [1, 9]]) }] }}><Shade id="acloud" c={['#FFFFFF', '#CDBDF2']} /><Path d="M44 84a11 11 0 0 1 2-22 16 16 0 0 1 30-5 13 13 0 0 1 22 8 10 10 0 0 1 4 19z" fill="url(#acloud)" /></Bit>
  </>);
  if (id === 'strong') return (<>
    <Bit style={{ opacity: STILL ? 0.3 : obK(sway, [[0, 0.42], [1, 0.16]]) }}><Ellipse cx={80} cy={86} rx={52} ry={5} fill="#00120A" /></Bit>
    <Bit style={lift}><Shade id="asteel" c={STEEL} /><Shade id="airon" c={IRON} />
      <Rect x={18} y={42} width={124} height={9} rx={3} fill="url(#asteel)" />
      <Path d="M62 43v7M66 43v7M70 43v7M74 43v7M78 43v7M82 43v7M86 43v7M90 43v7M94 43v7M98 43v7" stroke="#6C7884" strokeWidth={1} opacity={0.7} />
      <G fill="url(#airon)"><Rect x={42} y={15} width={14} height={63} rx={5} /><Rect x={30} y={22} width={11} height={49} rx={4} /><Rect x={104} y={15} width={14} height={63} rx={5} /><Rect x={119} y={22} width={11} height={49} rx={4} /></G>
      <G fill="#fff" opacity={0.28}><Rect x={44} y={19} width={2.5} height={54} rx={1.2} /><Rect x={32} y={26} width={2} height={41} rx={1} /><Rect x={106} y={19} width={2.5} height={54} rx={1.2} /><Rect x={121} y={26} width={2} height={41} rx={1} /></G>
      <G fill="url(#asteel)"><Rect x={23} y={38} width={6} height={17} rx={2} /><Rect x={131} y={38} width={6} height={17} rx={2} /><Rect x={57} y={39} width={4} height={15} rx={1.5} /><Rect x={99} y={39} width={4} height={15} rx={1.5} /></G></Bit>
  </>);
  if (id === 'save') return (<>
    <Bit><Ellipse cx={80} cy={86} rx={44} ry={6} fill="#5A3A00" opacity={0.28} /></Bit>
    {[0, 1, 2, 3, 4].map((i) => {
      const d = i * 0.08, y = 74 - i * 11, x = 80 + [0, 3, -2, 2, 0][i];
      return (
        <Bit key={i} style={{ opacity: obK(t, [[0, 0], [d + 0.001, 0], [d + 0.06, 1], [0.92, 1], [1, 0]]), transform: [{ translateY: obK(t, [[0, -50], [d + 0.001, -50], [d + 0.12, 0], [1, 0]]) }] }}>
          <Shade id={`arim${i}`} side c={['#8A5A00', '#E9B23A', '#FFE9A6', '#C98A10', '#7A4E00']} /><Shade id={`aface${i}`} c={['#FFF2BF', '#F6C94C', '#DFA020']} />
          <Path d={`M${x - 34} ${y}v10a34 11 0 0 0 68 0v-10z`} fill={`url(#arim${i})`} />
          <Path d={[-28, -21, -14, -7, 0, 7, 14, 21, 28].map((k) => `M${x + k} ${y + 11 * Math.sqrt(1 - (k / 34) ** 2)}v10`).join('')} stroke="#7A4E00" strokeWidth={1} opacity={0.4} />
          <Ellipse cx={x} cy={y} rx={34} ry={11} fill={`url(#aface${i})`} stroke="#B67C0C" strokeWidth={0.8} /><Ellipse cx={x} cy={y} rx={26} ry={7.8} fill="none" stroke="#B67C0C" strokeWidth={1.4} />
          <Path d={`M${x + 6} ${y - 3}c-3-2-12-2-12 .6 0 2.6 12 1.8 12 4.6 0 2.6-9 2.6-12 .4M${x} ${y - 6}v12`} fill="none" stroke="#9A6400" strokeWidth={2} strokeLinecap="round" />
        </Bit>
      );
    })}
  </>);
  if (id === 'read') return (<>
    <Bit><Shade id="apage" side c={['#FFFDF6', '#F6EFDD', '#CDBF9F', '#FFFDF6', '#F3EBD7']} /><Ellipse cx={80} cy={86} rx={60} ry={5} fill="#001A1E" opacity={0.3} />
      <Path d="M80 30C64 20 40 19 22 24v54c18-5 42-4 58 6 16-10 40-11 58-6V24c-18-5-42-4-58 6z" fill="#083F49" />
      <Path d="M80 29C64 19 42 18 27 22v53c16-4 38-3 53 6 15-9 37-10 53-6V22c-15-4-37-3-53 7z" fill="#D9CDB2" />
      <Path d="M80 27C64 17 43 16 29 20v52c15-4 37-3 51 6 14-9 36-10 51-6V20c-14-4-35-3-51 7z" fill="url(#apage)" />
      <Path d="M36 28c12-2 25-1 36 4M36 36c12-2 25-1 36 4M36 44c12-2 25-1 36 4M36 52c12-2 25-1 36 4M36 60c10-2 18-1 25 1M88 32c11-5 24-6 36-4M88 40c11-5 24-6 36-4M88 48c11-5 24-6 36-4M88 56c11-5 24-6 36-4" stroke="#7F7868" strokeWidth={1.7} strokeLinecap="round" fill="none" opacity={0.75} /></Bit>
    <Bit style={{ transform: [{ scaleX: STILL ? 1 : obK(t, [[0, 1], [0.2, 1], [0.8, -1], [1, -1]]) }] }}><Shade id="aturn" side c={['#CFC2A4', '#FFFDF6', '#EFE6D0']} /><Path d="M80 27c15-10 33-12 48-8v51c-15-4-34-2-48 8z" fill="url(#aturn)" /><Path d="M88 31c11-5 22-6 33-4M88 39c11-5 22-6 33-4M88 47c11-5 22-6 33-4" stroke="#7F7868" strokeWidth={1.7} strokeLinecap="round" fill="none" opacity={0.6} /></Bit>
    <Bit><Path d="M77 26h6v62l-3-4-3 4z" fill="#E5483B" /></Bit>
  </>);
  if (id === 'trip') return (<>
    <Bit style={{ transform: [{ translateX: STILL ? 0 : obK(sway, [[0, 10], [1, -10]]) }] }}><Shade id="atc" c={['#FFFFFF', '#FFD9BF']} /><Path d="M96 88a9 9 0 0 1 1-18 14 14 0 0 1 26-4 11 11 0 0 1 18 7 8 8 0 0 1 2 15z" fill="url(#atc)" /><Path d="M22 34a6 6 0 0 1 1-12 9 9 0 0 1 17-2 7 7 0 0 1 11 4 5 5 0 0 1 2 10z" fill="url(#atc)" opacity={0.85} /></Bit>
    <Bit><Path d="M4 74Q70 6 150 40" fill="none" stroke="#fff" strokeOpacity={0.65} strokeWidth={2.5} strokeDasharray="1 7" strokeLinecap="round" /></Bit>
    <Animated.View style={{ position: 'absolute', left: -32, top: -32, width: 64, height: 64, transform: [{ translateX: along(t, TRIP, 0) }, { translateY: along(t, TRIP, 1) }, { rotate: t.interpolate({ inputRange: [0, 0.42, 0.85, 1], outputRange: ['-45deg', '-12deg', '22deg', '22deg'] }) }] }}>
      <Svg width={64} height={64} viewBox="-32 -32 64 64"><Shade id="abody" c={['#FFFFFF', '#F2F5F8', '#A9B5C2']} /><Shade id="awing" c={['#DDE5EC', '#93A1AF']} />
        <Path d="M6-3L-8-27h-6L-6-3zM6 3L-8 27h-6L-6 3z" fill="url(#awing)" /><Path d="M-20-2l-7-10h-4l4 10zM-20 2l-7 10h-4l4-10z" fill="url(#awing)" />
        <Rect x={-5} y={-18} width={9} height={4.5} rx={2.2} fill="#56626F" /><Rect x={-5} y={13.5} width={9} height={4.5} rx={2.2} fill="#56626F" />
        <Path d="M-29-2.5C-20-5 10-5.5 20-5c6 .4 10 3 10 5s-4 4.600-10 5c-10 .5-40 0-49-2.500z" fill="url(#abody)" /><Path d="M21-3.500c3 .4 5 1.800 5.500 3.500-.5 1.700-2.500 3.100-5.500 3.500z" fill="#2B3A4A" /><Path d="M-16-2.800h32" stroke="#4D6177" strokeWidth={1.500} strokeDasharray="1.500 2" /></Svg>
    </Animated.View>
  </>);
  if (id === 'race') return (<>
    <Bit><Rect x={16} y={9} width={128} height={80} rx={14} fill="#00252B" opacity={0.3} /><Rect x={16} y={6} width={128} height={80} rx={14} fill="#EEF1EA" />
      <Path d="M16 20a14 14 0 0 1 14-14h26l-10 30-30 8z" fill="#BFE3B4" /><Path d="M144 56v16a14 14 0 0 1-14 14H92c8-16 26-28 52-30z" fill="#A9D8F2" />
      <Path d="M16 56l128-34M62 6l22 80M108 6l10 80M16 74l60-16" stroke="#fff" strokeWidth={5} /><Path d="M40 6L28 86" stroke="#fff" strokeWidth={3.500} />
      <Path d="M32 72C48 40 66 84 84 54S108 44 122 28" fill="none" stroke="#C2410C" strokeWidth={7} strokeLinecap="round" opacity={0.25} /><Path d="M32 72C48 40 66 84 84 54S108 44 122 28" fill="none" stroke="#FC5A1E" strokeWidth={4.500} strokeLinecap="round" />
      <Circle cx={32} cy={72} r={4.500} fill="#fff" stroke="#14823F" strokeWidth={3} />
      <Path d="M122 29V9" stroke="#2B3A4A" strokeWidth={2} strokeLinecap="round" /><Rect x={122} y={9} width={16} height={11} fill="#fff" /><Path d="M122 9h4v3.700h-4zM130 9h4v3.700h-4zM126 12.700h4v3.700h-4zM134 12.700h4v3.700h-4zM122 16.400h4V20h-4zM130 16.400h4V20h-4z" fill="#1C232B" /></Bit>
    <Animated.View style={{ position: 'absolute', left: -8, top: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: '#1E6BFF', borderWidth: 3, borderColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, transform: [{ translateX: along(t, RACE, 0) }, { translateY: along(t, RACE, 1) }] }} />
  </>);
  if (id === 'side') return (
    <Animated.View style={[StyleSheet.absoluteFill, lift]}>
      <Bit style={{ transformOrigin: '80px 66px', transform: [{ scaleY: STILL ? 1.1 : obK(flick, [[0, 0.9], [1, 1.25]]) }] }}><Shade id="aflame" c={['#FFF6C9', '#FFC23C', '#FF6A1A', '#FF6A1A00']} /><Path d="M71 66h18c1 10-4 18-9 26-5-8-10-16-9-26z" fill="url(#aflame)" /><Path d="M76 66h8c0 6-2 10-4 14-2-4-4-8-4-14z" fill="#FFFBEA" /></Bit>
      <Bit><Shade id="arocket" side c={['#B7C3D1', '#FFFFFF', '#F3F6F9', '#8D9BAB']} /><Shade id="anose" side c={['#A3271E', '#F0574A', '#8E1F17']} /><Shade id="afin" c={['#E5483B', '#8E1F17']} />
        <Path d="M66 40L52 60l1 10 14-8zM94 40l14 20-1 10-14-8z" fill="url(#afin)" /><Rect x={72} y={61} width={16} height={6} rx={2} fill="#39434E" />
        <Path d="M80 3c14 12 19 32 13 59H67C61 35 66 15 80 3z" fill="url(#arocket)" /><Path d="M80 3c6 5 10 11 12 19H68c2-8 6-14 12-19z" fill="url(#anose)" />
        <Circle cx={80} cy={36} r={8.500} fill="#8D9BAB" /><Circle cx={80} cy={36} r={6.300} fill="#123A78" /><Path d="M75.500 35a5 5 0 0 1 5-4" stroke="#BFE0FF" strokeWidth={2} strokeLinecap="round" fill="none" /><Path d="M66 53h28" stroke="#8D9BAB" strokeWidth={1.200} /></Bit>
    </Animated.View>);
  return (<>
    <Bit style={{ transformOrigin: '24px 0px', transform: [{ scaleX: STILL ? 1 : obK(sway, [[0, 0.28], [1, 1]]) }] }}><Shade id="apaint" c={['#FFE08A', '#FFC93C', '#F0AE1C']} /><Path d="M28 20h108l-3 6 4 7-4 8 3 11H92v8a3 3 0 0 1-6 0v-8H62v14a3.500 3.500 0 0 1-7 0V52H28z" fill="url(#apaint)" /></Bit>
    <Bit style={{ transform: [{ translateX: STILL ? 30 : obK(sway, [[0, -34], [1, 34]]) }] }}><Shade id="aroll" c={['#FFF3C9', '#FFD257', '#E5A014', '#A86F00']} /><Shade id="ametal" c={STEEL} /><Shade id="agrip" side c={['#1B2129', '#56616D', '#1B2129']} />
      <Path d="M108 36h12v22H80v10" fill="none" stroke="#67727E" strokeWidth={5} strokeLinejoin="round" /><Path d="M108 35h11v22H79v10" fill="none" stroke="#DDE4EA" strokeWidth={2} strokeLinejoin="round" />
      <Rect x={50} y={16} width={60} height={38} rx={9} fill="url(#aroll)" /><Rect x={106} y={19} width={6} height={32} rx={3} fill="url(#ametal)" /><Rect x={56} y={20} width={46} height={4} rx={2} fill="#fff" opacity={0.6} />
      <Rect x={73} y={66} width={14} height={28} rx={5} fill="url(#agrip)" /></Bit>
  </>);
}
// A goal goes round and round; a project fills up to a flag.
function ModeArt({ mode, color }) {
  const t = useLoop(3000, STILL, false);
  if (mode === 'goal') return (
    <Animated.View style={{ width: 26, height: 26, transform: [{ rotate: STILL ? '0deg' : t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={26} height={26} viewBox="0 0 26 26"><Path d="M22.5 13a9.5 9.5 0 1 1-3-6.9M20 2v5h-5" stroke={color} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
    </Animated.View>);
  return (
    <View style={{ width: 92, height: 26, justifyContent: 'center' }}>
      <View style={{ width: 74, height: 5, borderRadius: 3, backgroundColor: rgba(color, 0.2), overflow: 'hidden' }}>
        <Animated.View style={{ width: 74, height: 5, borderRadius: 3, backgroundColor: color, transform: [{ translateX: STILL ? 0 : obK(t, [[0, -74], [0.7, 0], [1, 0]]) }] }} />
      </View>
      <Svg width={18} height={26} viewBox="0 0 18 26" style={{ position: 'absolute', left: 72, top: 0 }}><Path d="M4 23V4l11 4-11 5" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" fill={color} /></Svg>
    </View>);
}

/* ---------- 0. welcome ---------- */
function Stack() {
  const bob = useLoop(5000, STILL);
  return (
    <Animated.View style={{ flex: 1, minHeight: 230, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: obK(bob, [[0, 0], [1, -7]]) }] }}>
      {[[140, '#FFFFFF'], [172, '#FF7A1A'], [198, '#2F7BF6']].map(([w, c], j) => (
        <Pop key={c} delay={(2 - j) * 220} from={-420}><View style={[s0.block, { width: w, backgroundColor: c }]} /></Pop>
      ))}
    </Animated.View>
  );
}

/* ---------- 1. pick ---------- */
function Tile({ g, on, dim, j, burst, onPress }) {
  const v = useRef(new Animated.Value(on ? 2 : dim ? 0 : 1)).current;
  useEffect(() => { Animated.spring(v, { toValue: on ? 2 : dim ? 0 : 1, damping: 12, stiffness: 190, useNativeDriver: true }).start(); }, [on, dim]);
  const W = (SW - 10) / 2, k = Math.min(1, (W - 8) / 160);
  return (
    <Pop delay={120 + j * 60} from={50} style={{ width: W, zIndex: on ? 2 : 1 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={g.name} onPress={onPress}>
        <Animated.View style={[s0.tile, { opacity: obK(v, [[0, 0.62], [1, 1]]), transform: [{ scale: STILL ? 1 : v.interpolate({ inputRange: [0, 1, 2], outputRange: [0.95, 1, 1.035] }) }] }]}>
          <View style={StyleSheet.absoluteFill}><Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10"><Defs><LinearGradient id={`atile-${g.art}`} x1="0" y1="0" x2="0" y2="1">{[[0, 0.9], [0.4, 0.62], [0.74, 0.1], [1, 0.04]].map(([o, a]) => <Stop key={o} offset={o} stopColor={g.tile ?? g.tone} stopOpacity={a} />)}</LinearGradient></Defs><Rect width="10" height="10" fill={`url(#atile-${g.art})`} /></Svg></View>
          <View pointerEvents="none" style={{ position: 'absolute', top: 8, left: W / 2 - 80, width: 160, height: 96, transform: [{ scale: k }] }}><Art id={g.art} /></View>
          <Text style={s0.tileText}>{g.name}</Text>
          {on && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 3, borderColor: OB_BLUE, borderRadius: 24 }]} />}
          {on && <Pop from={0} style={s0.ok}><Icon d="check" color="#FFFFFF" size={18} w={3.5} /></Pop>}
        </Animated.View>
        {on && burst > 0 && <Bits key={burst} n={14} size={105} colors={['#FFFFFF', g.tile ?? g.tone, '#FFD24A']} />}
      </Pressable>
    </Pop>
  );
}

/* ---------- 2. steps ---------- */
function Field({ value, onChange, onSubmit, placeholder, label, children = null }) {
  return (
    <View style={s0.field}>
      <TextInput value={value} onChangeText={onChange} onSubmitEditing={onSubmit} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor="#697083" returnKeyType="done" maxLength={80} style={s0.input} />
      {children}
    </View>
  );
}
const Small = ({ label, tone, onPress, disabled = false }) => <Pressable disabled={disabled} accessibilityRole="button" onPress={onPress} style={[s0.small, { backgroundColor: tone, opacity: disabled ? 0.5 : 1 }]}><Text style={s0.smallText}>{label}</Text></Pressable>;
function StepsPage({ goal, up }) {
  const [open, setOpen] = useState(null); // the to-do being broken up
  const [own, setOwn] = useState(''), [part, setPart] = useState('');
  const field = useRef(null), sent = useRef({ raw: '', id: '', at: 0 });
  const edit = (id, fn) => up((g) => ({ ...g, steps: g.steps.map((s) => (s.id === id ? fn(s) : s)) }));
  const add = (type) => {
    const name = cap(own.trim());
    if (!name) return field.current?.focus();
    const id = `mine-${Date.now()}`;
    sent.current = { raw: own, id, at: Date.now() };
    setOwn(''); spring();
    up((g) => ({ ...g, steps: [...g.steps, type === 'habit' ? hb(id, name, D7(0, 2, 4), '7:00 pm') : { ...td(new Date().getHours() >= 19 ? NOW + 1 : NOW, name, '7:00 pm'), id }] }));
  };
  // iOS empties the field a moment after add is tapped, so a letter typed in between comes in behind the old text.
  // Within 120ms it's the end of what was just added (a thumb still landing); after that it starts the next one.
  const typed = (t) => {
    const { raw, id, at } = sent.current;
    if (!t || !raw || !t.startsWith(raw)) { if (t) sent.current = { raw: '', id: '', at: 0 }; return setOwn(t); }
    const late = Date.now() - at < 120;
    if (t.length === raw.length) return late ? undefined : setOwn(t);
    if (late) edit(id, (x) => ({ ...x, name: cap(t.trim()) })); else setOwn(t.slice(raw.length));
  };
  const addPart = (s) => {
    const name = cap(part.trim());
    if (!name) return;
    setPart(''); spring();
    edit(s.id, (x) => ({ ...x, subs: [...(x.subs ?? []), { id: `${Date.now()}`, name, done: false }] }));
  };
  // The newest sits on top, right under the buttons, so you see it land even with the keyboard up.
  return (
    <>
      <Title text="What gets you there?" sub="A habit repeats. A to-do happens once." />
      <Pop delay={200} style={s0.card}>
        <View style={[s0.inset, { marginTop: 0 }]}><TextInput ref={field} value={own} onChangeText={typed} accessibilityLabel="What do you want to do?" placeholder="Type what you want to do" placeholderTextColor="#5F6678" returnKeyType="done" maxLength={80} style={[s0.input, { height: 50 }]} /></View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {[['habit', 'Add a habit'], ['todo', 'Add a to-do']].map(([type, label]) => (
            <Pressable key={type} accessibilityRole="button" onPress={() => add(type)} style={({ pressed }) => [s0.small, { flex: 1, height: 48, flexDirection: 'row', gap: 8, backgroundColor: CTA }, pressed && { opacity: 0.8 }]}>
              <View style={{ width: 16, height: 16, borderRadius: type === 'habit' ? 8 : 5, borderWidth: 2.5, borderColor: '#FFFFFF' }} /><Text style={s0.smallText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </Pop>
      <Pop delay={280} style={[s0.card, { marginTop: 12 }]}>
        <View style={s0.head}><Text style={s0.name}>{goal.name}</Text><Tag label={goal.mode === 'goal' ? 'Goal' : 'Project'} ink={goal.tone} soft={goal.soft} /></View>
        {!goal.steps.length && <Text style={[s0.rowSub, { fontSize: 15, marginTop: 8 }]}>What you add shows up here.</Text>}
        {[...goal.steps].reverse().map((s, j) => {
          const todo = s.type === 'todo', on = open === s.id, n = s.subs?.length ?? 0;
          return (
            <View key={s.id} style={j > 0 && s0.line}>
              <View style={s0.row}>
                <View style={{ width: 22, height: 22, borderRadius: todo ? 6 : 11, borderWidth: 2.5, borderColor: goal.tone }} />
                <View style={{ flex: 1 }}><Text style={s0.rowName}>{s.name}</Text><Text style={s0.rowSub}>{todo ? 'To-do, once' : 'Habit, repeats'}</Text></View>
                {todo && <Pressable hitSlop={8} accessibilityRole="button" onPress={() => { if (on) addPart(s); spring(); setPart(''); setOpen(on ? null : s.id); }} style={[s0.pill, { backgroundColor: on ? goal.tone : goal.soft }]}><Text style={[s0.tagText, { color: on ? '#FFFFFF' : goal.tone }]}>{on ? 'Done' : n ? `${n} ${n === 1 ? 'part' : 'parts'}` : 'Break it up'}</Text></Pressable>}
                <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={`Remove ${s.name}`} onPress={() => { spring(); up((g) => ({ ...g, steps: g.steps.filter((x) => x.id !== s.id) })); }} style={{ padding: 4 }}><Icon d="x" color={OB_MUTED} size={15} /></Pressable>
              </View>
              {on && (
                <View style={{ marginLeft: 34, marginBottom: 10 }}>
                  {(s.subs ?? []).map((p) => (
                    <View key={p.id} style={[s0.row, { minHeight: 40 }]}>
                      <View style={{ width: 18, height: 18, borderRadius: 5, borderWidth: 2, borderColor: goal.tone }} />
                      <Text style={[s0.part, { flex: 1 }]}>{p.name}</Text>
                      <Pressable hitSlop={14} accessibilityRole="button" accessibilityLabel={`Remove ${p.name}`} onPress={() => { spring(); edit(s.id, (x) => ({ ...x, subs: x.subs.filter((y) => y.id !== p.id) })); }} style={{ padding: 4 }}><Icon d="x" color={OB_MUTED} size={13} /></Pressable>
                    </View>
                  ))}
                  <View style={s0.inset}>
                    <TextInput autoFocus value={part} onChangeText={setPart} onSubmitEditing={() => addPart(s)} blurOnSubmit={false} accessibilityLabel={`Add a smaller part to ${s.name}`} placeholder="Add a smaller part" placeholderTextColor="#5F6678" returnKeyType="done" maxLength={80} style={[s0.input, { fontSize: 15 }]} />
                    <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Add this part" disabled={!part.trim()} onPress={() => addPart(s)} style={{ padding: 8, opacity: part.trim() ? 1 : 0.4 }}><Icon d="plus" color={goal.tone} size={18} w={3.5} /></Pressable>
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </Pop>
    </>
  );
}

/* ---------- the real My Day, to look at ---------- */
const nope = () => {}, SCROLLER = { sv: { current: null }, sc: { y: 0, h: 0, ch: 0 } };
function MyDayView({ goals, loose = [], n }) {
  return (
    <View pointerEvents="none" style={s0.phone}>
      <Sky />
      <Header kicker={dt(n).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} title="My Day" />
      <View style={{ paddingHorizontal: 12 }}><Day key={n} n={n} goals={goals} loose={loose} checks={{}} toggle={nope} onItem={nope} onSubs={nope} onFocus={nope} onDrop={nope} onMove={nope} onLock={nope} onGoal={nope} scroller={SCROLLER} /></View>
    </View>
  );
}

/* ---------- 3. when ---------- */
// One card per step, like the editor in the app: the one you're on is open, the rest fold to a line. tops: where each card starts.
function WhenPage({ goal, up, cur, setCur, placed, burst, tops }) {
  const [show, setShow] = useState(null); // the day tapped last
  useEffect(() => { setShow(null); }, [cur]);
  const find = (id) => goal.steps.find((x) => x.id === id);
  const s = find(cur) ?? find(placed.filter(find).at(-1)) ?? goal.steps[0]; // what My Day below is showing
  const own = show?.it ?? s;
  const n = show && occurs(own, show.n) ? show.n : AHEAD.map((d) => NOW + d).find((d) => occurs(own, d)) ?? NOW;
  return (
    <>
      <Title text="When will you do it?" sub="Tap one to open it." />
      <View style={{ gap: 8, zIndex: 2 }} onLayout={(e) => { tops.current.list = e.nativeEvent.layout.y; }}>
        {goal.steps.map((x) => {
          const on = x.id === cur, ok = placed.includes(x.id), todo = x.type === 'todo';
          return (
            <View key={x.id} onLayout={(e) => { tops.current[x.id] = e.nativeEvent.layout.y; }} style={[s0.card, { paddingVertical: 4 }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${x.name}, ${ok ? whenSay(x) : 'not planned yet'}`} onPress={() => { Keyboard.dismiss(); spring(); setCur(on ? null : x.id); }} style={s0.row}>
                <View style={{ width: 24, height: 24, borderRadius: todo ? 7 : 12, borderWidth: ok ? 0 : 2.5, borderColor: goal.tone, backgroundColor: ok ? goal.tone : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{ok && <Icon d="check" color="#FFFFFF" size={15} w={4} />}</View>
                <View style={{ flex: 1 }}>
                  <Text style={[s0.rowName, on && { fontSize: 19 }]}>{x.name}</Text>
                  {!on && <Text style={[s0.rowSub, ok && { color: goal.tone }]}>{ok ? whenSay(x) : 'Not planned yet'}</Text>}
                </View>
                <Tag label={todo ? 'To-do' : 'Habit'} ink={goal.tone} soft={goal.soft} />
                <View style={{ transform: [{ rotate: on ? '90deg' : '-90deg' }] }}><Icon d="back" color={OB_MUTED} size={16} /></View>
              </Pressable>
              {on && <WhenEdit s={x} goal={goal} up={up} setShow={setShow} />}
            </View>
          );
        })}
      </View>
      <Pop delay={260} style={{ marginTop: 12 }}><MyDayView n={n} goals={[{ ...goal, steps: goal.steps.filter((x) => x.id === s.id || placed.includes(x.id)).flatMap(spreadParts) }]} />{burst > 0 && <Bits key={burst} n={14} size={120} />}</Pop>
    </>
  );
}
function WhenEdit({ s, goal, up, setShow }) {
  const [open, setOpen] = useState(null); // 'time' or 'date': the picker that is out
  const [part, setPart] = useState(null); // the part being given its own day and time
  const habit = s.type === 'habit', month = monthly(s), p = s.subs?.find((x) => x.id === part) ?? null;
  const it = p ? { ...s, date: p.date ?? s.date, at: p.at ?? s.at, when: p.when ?? s.when } : s; // what the day and time below belong to
  const set = (fn) => up((g) => ({ ...g, steps: g.steps.map((x) => (x.id === s.id ? fn(x) : x)) }));
  // A part that gets a day or a time of its own keeps all three from then on.
  const put = (v) => (p ? set((x) => ({ ...x, subs: x.subs.map((y) => (y.id === p.id ? { ...y, date: it.date, at: it.at, when: it.when, ...v } : y)) })) : set((x) => ({ ...x, ...v })));
  const setDate = (n) => { setShow({ n, it: { ...it, date: n } }); if (p) put({ date: n }); else set((x) => onDate(x, n)); };
  const tapDay = (i) => {
    setShow({ n: NOW + ((i - wd(NOW) + 7) % 7) });
    set((x) => { const days = x.days.map((v, j) => (j === i ? (v ? 0 : 1) : v)); return days.some(Boolean) ? { ...x, days } : x; }); // a habit keeps at least one day
  };
  const pickPart = (id) => { spring(); setPart(id); setOpen(null); const y = s.subs.find((x) => x.id === id); setShow(y?.date != null ? { n: y.date, it: { ...s, date: y.date } } : null); };
  const later = !habit && it.date >= NOW + 7, timed = it.when !== 'Anytime', other = !TIMES.includes(it.at);
  const chip = (key, label, on, onPress, style?) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s0.time, style, { backgroundColor: on ? goal.tone : goal.soft }]}><Text numberOfLines={1} adjustsFontSizeToFit style={[s0.tagText, { color: on ? '#FFFFFF' : goal.tone }]}>{label}</Text></Pressable>;
  const round = (key, label, text, on, onPress, top = null) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={onPress} style={{ flex: 1, alignItems: 'center', paddingVertical: top ? 4 : 2 }}>
      {top && <Text style={s0.dow}>{top}</Text>}
      <View style={[s0.date, !top && { marginTop: 0 }, { backgroundColor: on ? goal.tone : goal.soft }]}><Text style={[s0.dateText, text === 'Last' && { fontSize: 12.5 }, { color: on ? '#FFFFFF' : goal.tone }]}>{text}</Text></View>
    </Pressable>
  );
  const flip = (k) => { spring(); setOpen(open === k ? null : k); };
  const link = (label, onPress) => <Pressable hitSlop={12} accessibilityRole="button" onPress={onPress}><Text style={[s0.tagText, { color: goal.tone }]}>{label}</Text></Pressable>;
  return (
    <View style={{ paddingBottom: 12 }}>
      {!!s.subs?.length && <View style={[s0.chips, { gap: 7, marginTop: 0, marginBottom: 12 }]}>
        {chip('all', 'Whole to-do', !p, () => pickPart(null))}
        {s.subs.map((x) => chip(x.id, x.name, part === x.id, () => pickPart(x.id)))}
      </View>}
      {habit && <>
        <Text style={s0.ask}>How often?</Text>
        {/* monthly things, like moving money, mostly have a day and no hour */}
        <Two ink={goal.tone} style={{ marginTop: 6, marginBottom: 12 }} opts={[['week', 'Every week'], ['month', 'Every month']]} val={month ? 'month' : 'week'} set={(v) => { if (v === (month ? 'month' : 'week')) return; spring(); setShow(null); setOpen(null); put({ every: v, when: v === 'month' ? 'Anytime' : 'time' }); }} />
      </>}
      <View style={s0.head}>
        <Text style={s0.ask}>{month ? 'Which day of the month?' : habit ? 'Which days?' : 'Which day?'}</Text>
        {!habit && link(open === 'date' ? 'Close' : later ? longDate(dt(it.date)) : 'Another date', () => flip('date'))}
        {habit && !month && !s.days.every(Boolean) && link('Every day', () => put({ days: ALL }))}
      </View>
      {month ? (
        <View style={{ marginTop: 6 }}>
          {[0, 7, 14, 21, 28].map((r) => <View key={r} style={{ flexDirection: 'row' }}>{[1, 2, 3, 4, 5, 6, 7].map((j) => {
            const d = r + j > 31 ? 'last' : r + j;
            return r + j > 32 ? <View key={j} style={{ flex: 1 }} /> : round(d, d === 'last' ? 'Last day of the month' : `The ${ord(d)}`, d === 'last' ? 'Last' : d, s.dom === d, () => { setShow(null); put({ dom: d }); });
          })}</View>)}
          {s.dom > 28 && <Text style={[s0.rowSub, { marginTop: 6 }]}>Some months have no {ord(s.dom)}. Pick Last for the end of every month.</Text>}
        </View>
      ) : open === 'date' ? <DateTimePicker mode="date" display="inline" minimumDate={dt(NOW)} value={dt(it.date)} themeVariant="light" accentColor={goal.tone} onChange={(_e, d) => { if (d) { spring(); setDate(num(d)); setOpen(null); } }} /> : (
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (habit ? round(d, FULL[d], DAY[d][0], !!s.days[d], () => tapDay(d))
            : round(d, longDate(dt(NOW + d)), dt(NOW + d).getDate(), it.date === NOW + d, () => setDate(NOW + d), DAY[wd(NOW + d)])))}
        </View>)}
      <Text style={[s0.ask, { marginTop: 12 }]}>What time?</Text>
      <Two ink={goal.tone} style={{ marginTop: 6, marginBottom: 0 }} opts={[[true, 'Pick a time'], [false, 'No set time']]} val={timed} set={(v) => { spring(); setOpen(null); put({ when: v ? 'time' : 'Anytime' }); }} />
      {timed && <View style={[s0.chips, { gap: 5, flexWrap: 'nowrap' }]}>
        {TIMES.map((t) => chip(t, t.replace(':00', ''), it.at === t && open !== 'time', () => { if (open === 'time') flip('time'); put({ at: t }); }, s0.snug))}
        {chip('other', other ? it.at : 'Other', other || open === 'time', () => flip('time'), s0.snug)}
      </View>}
      {timed && open === 'time' && <DateTimePicker mode="time" display="spinner" minuteInterval={5} value={fromAt(it.at)} themeVariant="light" textColor={OB_INK} onChange={(_e, d) => d && put({ at: toAt(d) })} style={{ height: 160 }} />}
      <Text accessibilityLiveRegion="polite" style={[s0.rowName, { color: goal.tone, marginTop: 12 }]}>{p && p.date == null ? 'Goes with the whole to-do' : whenSay(it)}</Text>
      {p?.date != null && <Pressable hitSlop={8} accessibilityRole="button" onPress={() => { setShow(null); put({ date: undefined, at: undefined, when: undefined }); }} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}><Text style={[s0.tagText, { color: OB_MUTED }]}>Keep it with the whole to-do</Text></Pressable>}
    </View>
  );
}

/* ---------- 4. tick ---------- */
const doneOf = (s, ticks) => (ticks[s.id] ? 1 : s.subs?.length ? s.subs.filter((p) => ticks[`${s.id}/${p.id}`]).length / s.subs.length : 0);
const Arc = Animated.createAnimatedComponent(Circle);
function Ring({ pct, tone, soft }) {
  const v = useRef(new Animated.Value(pct)).current, L = 2 * Math.PI * 28;
  useEffect(() => { if (STILL) v.setValue(pct); else Animated.spring(v, { toValue: pct, damping: 13, stiffness: 120, useNativeDriver: false }).start(); }, [pct]);
  return (
    <View style={{ width: 66, height: 66, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={66} height={66} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={33} cy={33} r={28} stroke={soft} strokeWidth={7} fill="none" />
        <Arc cx={33} cy={33} r={28} stroke={tone} strokeWidth={7} strokeLinecap="round" fill="none" strokeDasharray={L} strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [L, 0] })} opacity={pct > 0 ? 1 : 0} />
      </Svg>
      <Text style={{ fontSize: 14, fontWeight: '800', color: tone }}>{Math.round(pct * 100)}%</Text>
    </View>
  );
}
function Hint({ color, round }) { // breathing ring round the first box
  const t = useLoop(1300, STILL);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -6, top: -6, right: -6, bottom: -6, borderRadius: round ? 20 : 11, backgroundColor: color, opacity: STILL ? 0.2 : obK(t, [[0, 0.06], [1, 0.28]]) }} />;
}
function TickPage({ goal, ticks, setTicks }) {
  const [fire, setFire] = useState(null); // { id, n, k }
  const n = goal.steps.length, done = goal.steps.filter((s) => ticks[s.id]).length, pct = goal.steps.reduce((a, s) => a + doneOf(s, ticks), 0) / n;
  const [last, setLast] = useState(null);
  const tap = (s, p = null) => {
    const t = { ...ticks }, key = p ? `${s.id}/${p.id}` : s.id, on = !t[key];
    t[key] = on;
    if (p) t[s.id] = s.subs.every((x) => t[`${s.id}/${x.id}`]);
    else (s.subs ?? []).forEach((x) => { t[`${s.id}/${x.id}`] = on; });
    setTicks(t);
    setLast(on && p && t[s.id] ? 'parts' : 'tick');
    const all = goal.steps.every((x) => t[x.id]);
    if (on) setFire({ id: all ? 'all' : key, n: all ? 40 : p && !t[s.id] ? 5 : 14, k: Date.now() });
  };
  const some = Object.values(ticks).some(Boolean);
  const sub = done === n ? "All done. That's the feeling." : !some ? "Try it. Tap a box. We'll reset it after." : last === 'parts' ? 'Every part done, so the to-do is done.' : 'Every tick moves it forward.';
  const box = (key, on, tone, round, size, hint) => (
    <View style={{ width: size, height: size }}>
      {hint && <Hint color={tone} round={round} />}
      <Box quiet done={on} tone={tone} round={round} size={size} />
      {fire?.id === key && <Bits key={fire.k} n={fire.n} size={fire.n > 5 ? 70 : 34} colors={[tone, '#FFB52E', '#12B76A']} />}
    </View>
  );
  return (
    <>
      <Title text={'Tick it off,\nwatch it move'} />
      <Text accessibilityLiveRegion="polite" style={[s0.sub, { marginTop: -10, marginBottom: 18 }]}>{sub}</Text>
      <Pop delay={200}>
        <Bump on={done === n} style={s0.card}>
          <View style={[s0.head, { paddingBottom: 10 }]}>
            <View style={{ flex: 1 }}><Text style={s0.name}>{goal.name}</Text><Text style={[s0.rowSub, { marginTop: 2 }]}>{done} of {n} done</Text></View>
            <Ring pct={pct} tone={goal.tone} soft={goal.soft} />
          </View>
          {goal.steps.map((s, j) => {
            const on = !!ticks[s.id];
            return (
              <View key={s.id} style={s0.line}>
                <Sweep on={on} color={goal.tone}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name} onPress={() => tap(s)} style={s0.row}>
                    {box(s.id, on, goal.tone, s.type === 'habit', 24, j === 0 && !some)}
                    <View style={{ flex: 1 }}><Strike on={on} color={OB_MUTED}><Text style={[s0.rowName, on && { color: OB_MUTED }]}>{s.name}</Text></Strike><Text style={s0.rowSub}>{whenSay(s)}</Text></View>
                  </Pressable>
                </Sweep>
                {!!s.subs?.length && <View style={{ marginLeft: 36, marginBottom: 6 }}>{s.subs.map((p) => {
                  const key = `${s.id}/${p.id}`, pon = !!ticks[key];
                  return (
                    <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: pon }} accessibilityLabel={p.name} onPress={() => tap(s, p)} style={[s0.row, { minHeight: 44 }]}>
                      {box(key, pon, goal.tone, false, 20, false)}
                      <View style={{ flex: 1 }}><Strike on={pon} color={OB_MUTED}><Text style={[s0.part, pon && { color: OB_MUTED }]}>{p.name}</Text></Strike></View>
                    </Pressable>
                  );
                })}</View>}
              </View>
            );
          })}
          {fire?.id === 'all' && <Bits key={fire.k} n={40} size={190} />}
        </Bump>
      </Pop>
    </>
  );
}

/* ---------- 5. rhythm ---------- */
// The app's Rhythm, on the plan they just made: when the day peaks, and the next 7 days to fill in. Taps here are only for trying.
function RhythmPage({ goal }) {
  const [checks, setChecks] = useState({});
  const days = D7().map((_, d) => NOW + d), steps = goal.steps.flatMap(spreadParts), goals = [{ ...goal, steps }];
  const due = steps.flatMap((s) => days.filter((d) => occurs(s, d)).map((d) => `${d}|${s.id}`)), done = due.filter((k) => checks[k]).length;
  const timed = days.some((d) => itemsOn(goals, [], d).some((x) => x.min < 1440)), size = Math.min(34, Math.floor((SW - 59 - 36) / 7));
  return (
    <>
      <Title text="Find your rhythm" />
      <Text accessibilityLiveRegion="polite" style={[s0.sub, { marginTop: -10, marginBottom: 18 }]}>{!due.length ? 'See how your days flow. It fills in as you go.' : done === due.length ? "A full week. That's your rhythm." : done ? "Keep going. We'll reset it after." : 'See how your days flow. Try a box.'}</Text>
      <Pop delay={200} style={s0.phone}>
        <Sky />
        <Header kicker="Are you on track?" title="Rhythm" />
        <View style={{ marginHorizontal: -12 }}>{timed && <YourDay goals={goals} loose={[]} checks={{}} days={days} w={SW - 62} />}</View>
        <View style={[s0.card, { marginHorizontal: 12, marginTop: 10 }]}>
          <View style={s0.head}><Text style={s0.rowName}>Your next 7 days</Text>{due.length > 0 && <Text style={[s0.tagText, { color: goal.tone }]}>{done} of {due.length} done</Text>}</View>
          <View style={[s0.week, { marginTop: 10 }]}>{days.map((d) => <Text key={d} style={[s0.dow, { width: size, textAlign: 'center' }, d === NOW && { color: goal.tone }]}>{DAY[wd(d)][0]}</Text>)}</View>
          {steps.map((s) => (
            <View key={s.id} style={{ marginTop: 12, gap: 6 }}>
              <View><Text style={s0.rowName}>{s.name}</Text><Text style={s0.rowSub}>{whenSay(s)}</Text></View>
              {days.some((d) => occurs(s, d)) && <View style={s0.week}>{days.map((d) => {
                const k = `${d}|${s.id}`, cell = occurs(s, d) && !checks[k] ? <View style={{ width: size, height: size, borderRadius: size * 0.3, borderWidth: 2, borderColor: goal.tone, backgroundColor: goal.soft }} /> : <DayCell s={s} d={d} checks={checks} tone={[goal.soft, goal.tone]} size={size} />;
                return occurs(s, d) ? <Pressable key={d} hitSlop={5} accessibilityRole="checkbox" accessibilityState={{ checked: !!checks[k] }} accessibilityLabel={`${s.name}, ${dayName(d)}`} onPress={() => setChecks({ ...checks, [k]: !checks[k] })}><Bump on={!!checks[k]}>{cell}</Bump></Pressable> : <View key={d}>{cell}</View>;
              })}</View>}
            </View>
          ))}
        </View>
      </Pop>
    </>
  );
}

/* ---------- 5. brain dump ---------- */
function Orb() {
  const t = useLoop(1000, STILL);
  return (
    <View accessible accessibilityLabel="Sorting" style={{ alignItems: 'center', marginTop: 26 }}>
      <Animated.View style={{ transform: [{ scale: STILL ? 1 : obK(t, [[0, 0.86], [1, 1.12]]) }] }}>
        <Svg width={72} height={72}><Defs><RadialGradient id="obsort" cx="38%" cy="32%" r="70%"><Stop offset="0" stopColor="#E4D9FF" /><Stop offset="0.5" stopColor="#8A5CF6" /><Stop offset="1" stopColor="#2F7BF6" /></RadialGradient></Defs><Circle cx={36} cy={36} r={36} fill="url(#obsort)" /></Svg>
      </Animated.View>
    </View>
  );
}
// Talking fills in the same words as typing. Heard on the phone itself; anything that goes wrong leaves typing.
function useMic(text, setText) {
  const [on, setOn] = useState(false), [msg, setMsg] = useState(null);
  const base = useRef(''), live = useRef(false), t0 = useRef(0), level = useRef(new Animated.Value(0)).current;
  const start = () => {
    t0.current = Date.now();
    Speech.start({ interimResults: true, continuous: true, requiresOnDeviceRecognition: true, addsPunctuation: true, iosTaskHint: 'dictation', contextualStrings: ['Tsumiki'], volumeChangeEventOptions: { enabled: true, intervalMillis: 100 } });
  };
  const stop = () => { if (!live.current) return; live.current = false; setOn(false); level.setValue(0); Speech.abort(); };
  const fail = () => { stop(); setMsg("The microphone isn't available. You can type it instead."); };
  useEffect(() => () => { if (live.current) { live.current = false; Speech.abort(); } }, []);
  useSpeechRecognitionEvent('result', (e) => {
    if (!live.current) return;
    const all = `${base.current} ${e.results[0]?.transcript ?? ''}`.trim();
    if (e.isFinal) base.current = all;
    setText(all);
  });
  useSpeechRecognitionEvent('error', (e) => { if (live.current && e.error !== 'no-speech' && e.error !== 'aborted') fail(); });
  // iOS ends it by itself on a long pause: keep going until they tap.
  useSpeechRecognitionEvent('end', () => { if (live.current) { if (Date.now() - t0.current > 2000) start(); else stop(); } });
  useSpeechRecognitionEvent('volumechange', (e) => { if (live.current && !STILL) Animated.timing(level, { toValue: Math.min(Math.max(e.value, 0) / 10, 1), duration: 100, useNativeDriver: true }).start(); });
  const toggle = async () => {
    if (live.current) return stop();
    setMsg(null); Keyboard.dismiss();
    try {
      if (!Speech.isRecognitionAvailable() || !Speech.supportsOnDeviceRecognition()) return setMsg("The microphone isn't available. You can type it instead.");
      const ok = (await Speech.getPermissionsAsync()).granted || (await Speech.requestPermissionsAsync()).granted;
      if (!ok) return setMsg('To talk, allow the microphone in Settings. You can also type it.');
      base.current = text.trim(); live.current = true; setOn(true); start();
    } catch { fail(); }
  };
  return { on, msg, level, toggle, stop };
}
function DumpPage({ dump, setDump, sorted, sorting, example, asNote, setAsNote, head, setHead }) {
  const mic = useMic(dump, setDump);
  useEffect(() => { if (sorting || sorted) mic.stop(); }, [sorting, sorted]);
  return (
    <>
      <Title text={"What else is\non your mind?"} sub={asNote ? 'Give it a title, so it is easy to find later.' : 'Say it or type it. Tsumiki sorts it.'} />
      <Pop delay={200} style={s0.card}>
        <Two opts={[[false, 'Sort it for me'], [true, 'Just a note']]} val={asNote} set={setAsNote} />
        {asNote && <TextInput value={head} onChangeText={setHead} onFocus={mic.stop} accessibilityLabel="Note title" placeholder="Title" placeholderTextColor="#5F6678" returnKeyType="done" maxLength={80} style={s0.noteHead} />}
        <TextInput multiline value={dump} editable={!sorting} onFocus={mic.stop} onChangeText={setDump} accessibilityLabel={asNote ? 'Note details' : "What's on your mind"} placeholder={mic.on ? 'Listening' : asNote ? 'Write the details under it' : 'call mom, pay rent friday, stretch every day'} placeholderTextColor="#5F6678" style={[s0.dump, sorted && { minHeight: 56 }]} />
        {!sorted && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
          <View style={{ width: 54, height: 54 }}>
            <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 27, backgroundColor: rgba(CTA, 0.28), transform: [{ scale: obK(mic.level, [[0, 1], [1, 1.45]]) }] }]} />
            <Pressable disabled={sorting} accessibilityRole="button" accessibilityLabel={mic.on ? 'Stop listening' : 'Talk'} onPress={mic.toggle} style={({ pressed }) => [s0.mic, { backgroundColor: mic.on ? '#BF3127' : CTA }, pressed && { opacity: 0.85 }]}>
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round">{mic.on ? <Rect x={7} y={7} width={10} height={10} rx={2} fill="#FFFFFF" /> : <><Rect x={9} y={3} width={6} height={11} rx={3} fill="#FFFFFF" /><Path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}</Svg>
            </Pressable>
          </View>
          <Text accessibilityLiveRegion="polite" style={[s0.rowSub, { flex: 1, fontSize: 15 }]}>{mic.msg ?? (mic.on ? 'Listening. Tap when you are done.' : 'Tap to talk')}</Text>
        </View>}
      </Pop>
      {!dump && !asNote && !mic.on && <Pressable hitSlop={8} accessibilityRole="button" onPress={example} style={{ alignSelf: 'center', padding: 12, marginTop: 6 }}><Text style={s0.link}>Try an example</Text></Pressable>}
      {sorting && <Orb />}
      {sorted && <View style={{ gap: 9, marginTop: 14 }}>{sorted.map((x, j) => {
        const [label, ink, soft] = TAG[x.type];
        return (
          <Pop key={x.i} delay={j * 110} from={-70} style={[s0.card, { paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <Tag label={label} ink={ink} soft={soft} />
            <View style={{ flex: 1 }}><Text style={s0.rowName}>{x.name}</Text><Text style={s0.rowSub}>{x.where}</Text></View>
          </Pop>
        );
      })}</View>}
    </>
  );
}

/* ---------- 7. ready ---------- */
function ReadyPage({ plan }) {
  const week = AHEAD.map((d) => ({ n: NOW + d, items: itemsOn(plan.goals, plan.loose, NOW + d) }));
  const first = week.find((d) => d.items.length) ?? week[0], seen = new Set(first.items.map((x) => x.s.id)), next = [];
  for (const d of week) if (d.n > first.n) for (const x of d.items) if (!seen.has(x.s.id) && next.length < 3) { seen.add(x.s.id); next.push({ n: d.n, x }); }
  return (
    <>
      <Title text={first.n === NOW ? 'Your day is ready' : first.n < NOW + 7 ? 'Your week is ready' : 'Your plan is ready'} sub="This is My Day. It's here every morning." />
      <Pop delay={200}><MyDayView n={first.n} goals={plan.goals} loose={plan.loose} /></Pop>
      {next.length > 0 && <Pop delay={600} style={[s0.card, { marginTop: 10 }]}>
        <Text style={[s0.rowName, { marginBottom: 4 }]}>Coming up</Text>
        {next.map(({ n, x }) => <View key={x.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}><Text style={[s0.part, { flex: 1 }]}>{x.s.name}</Text><Text style={s0.rowSub}>{cap(dayName(n))}</Text></View>)}
      </Pop>}
      {plan.notes.length > 0 && <Text style={[s0.sub, { textAlign: 'center' }]}>{plan.notes.length === 1 ? '1 note is' : `${plan.notes.length} notes are`} waiting in Notes.</Text>}
    </>
  );
}

/* ---------- the flow ---------- */
// The plan as it would be saved. Habits start today, and only what they picked goes in.
function planOf(goal, sorted) {
  const from = (s) => (s.type === 'habit' ? { ...s, from: NOW } : s), got = sorted ?? [];
  return {
    goals: [{ ...goal, steps: [...goal.steps.flatMap(spreadParts), ...got.filter((x) => x.step && x.mine).map((x) => x.step)].map(from) }],
    loose: got.filter((x) => x.step && !x.mine).map((x) => from(x.step)),
    notes: got.filter((x) => x.type === 'note').map((x) => ({ id: `ob-${x.i}`, day: 'Today', title: x.name, parts: [{ h: '', b: x.body ?? (cap(x.raw) === x.name ? '' : x.raw) }] })),
  };
}
const NEEDS_STEPS = ['when', 'tick', 'rhythm', 'dump', 'ready', 'paywall'];
// draft: what loadDraft gave back. paywall(plan, finish) draws the last page. onSignIn: "Already a user".
export function Onboard({ pages, draft = null, onDraft = () => {}, onDone, onSignIn = null, paywall = null }: any) {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState(() => {
    const want = draft?.goal?.steps.length || !NEEDS_STEPS.includes(draft?.page) ? draft?.page : 'pick';
    if (pages.includes('paywall') && draft?.goal?.steps.length && (want === 'ready' || want === 'paywall')) return 'paywall';
    return pages.includes(want) && (want !== 'steps' || draft?.goal) ? want : pages[0];
  });
  const [dir, setDir] = useState(1);
  const [mode, setMode] = useState(draft?.mode ?? 'goal');
  const [goal, setGoal] = useState(draft?.goal ?? null);
  const [placed, setPlaced] = useState(draft?.placed ?? []);
  const nextUnset = () => goal?.steps.find((s) => !placed.includes(s.id))?.id ?? null;
  const [cur, setCur] = useState(nextUnset); // the step whose card is open
  const [dump, setDumpText] = useState(draft?.dump ?? '');
  const [sorted, setSorted] = useState(draft?.sorted ?? null);
  const [sorting, setSorting] = useState(false);
  const [ticks, setTicks] = useState({});
  const [ownText, setOwnText] = useState('');
  const [burst, setBurst] = useState(0);
  const [asNote, setNoteMode] = useState(draft?.asNote ?? false);
  const [head, setHeadText] = useState(draft?.head ?? ''); // the note's title
  const tops = useRef({});
  const presets = useRef(null);
  presets.current ??= PRESETS();
  const typer = useRef(null), sorter = useRef(null), sv = useRef(null);
  const up = (fn) => setGoal((g) => g && fn(g));

  useEffect(() => {
    readStill().finally(() => setReady(true));
    return () => { clearInterval(typer.current); clearTimeout(sorter.current); };
  }, []);
  useEffect(() => { onDraft({ page, mode, goal, placed, dump, sorted, asNote, head }); }, [page, mode, goal, placed, dump, sorted, asNote, head]);

  const i = pages.indexOf(page);
  const stopDump = () => { clearInterval(typer.current); clearTimeout(sorter.current); setSorting(false); };
  const go = (n) => {
    Keyboard.dismiss(); stopDump(); setBurst(0); setTicks({});
    setDir(n >= i ? 1 : -1);
    if (pages[n] === 'when') setCur(nextUnset());
    setPage(pages[n]);
  };
  const finish = () => onDone(planOf(goal, sorted));
  const next = () => (i === pages.length - 1 ? finish() : go(i + 1));

  const choose = (g) => {
    if (goal?.name === g.name && goal.mode === g.mode) return;
    setGoal({ ...g, steps: [] }); setPlaced([]); setBurst(Date.now());
    setSorted(null); // what was sorted may have gone to the other goal
  };
  const useOwn = () => {
    const name = cap(ownText.trim());
    if (!name) return;
    Keyboard.dismiss();
    choose(presets.current.find((p) => p.mode === mode && p.name.toLowerCase() === name.toLowerCase()) ?? ownGoal(name, mode));
  };
  const setDump = (t) => { clearInterval(typer.current); setSorted(null); setDumpText(t); };
  const setHead = (t) => { setSorted(null); setHeadText(t); };
  const example = () => {
    if (STILL) return setDump(EXAMPLE);
    let n = 0;
    clearInterval(typer.current);
    typer.current = setInterval(() => { n += 2; setDumpText(EXAMPLE.slice(0, n)); if (n >= EXAMPLE.length) clearInterval(typer.current); }, 40);
  };
  const setAsNote = (v) => { clearInterval(typer.current); setSorted(null); setNoteMode(v); };
  const sortIt = () => {
    const raw = dump.trim();
    if (asNote) {
      const n = head.trim() ? { title: head.trim(), body: raw } : splitCapture(raw); // no title: the first line is it
      Keyboard.dismiss(); spring();
      return setSorted([{ i: 0, type: 'note', name: cap(n.title), body: n.body, mine: false, step: null, where: 'In Notes' }]);
    }
    clearInterval(typer.current); Keyboard.dismiss(); setSorting(true);
    sorter.current = setTimeout(() => { setSorted(sortDump(dump, goal)); setSorting(false); }, STILL ? 0 : 950);
  };
  const skipDump = () => { setSorted(null); go(i + 1); };

  if (!ready) return null;
  if (page === 'paywall') return <View style={StyleSheet.absoluteFill}>{paywall(planOf(goal, sorted), finish)}</View>;

  const left = goal?.steps.filter((s) => !placed.includes(s.id)) ?? [];
  const now = goal?.steps.find((s) => s.id === cur && !placed.includes(s.id)); // open and not planned yet
  // Waits for the cards to fold or open, so there is somewhere to scroll to.
  const glide = (y) => setTimeout(() => (y == null ? sv.current?.scrollToEnd({ animated: !STILL }) : sv.current?.scrollTo({ y, animated: !STILL })), 60);
  const place = () => {
    spring();
    if (now) { setPlaced([...placed, cur]); setBurst(Date.now()); setCur(null); return glide(null); } // fold it, then down to My Day to see it land
    if (!left.length) return next();
    const id = left[0].id;
    setCur(id); setBurst(0); glide(id === goal.steps[0].id ? 0 : (tops.current.list ?? 0) + (tops.current[id] ?? 0));
  };
  const ticked = Object.values(ticks).some(Boolean);
  const foot = {
    welcome: ['Get started', true, next],
    pick: goal ? ['Plan it', true, next] : ['Pick one', false],
    steps: goal?.steps.length ? ['Next', true, next] : ['Add one to start', false],
    when: [now ? `Put it on my ${monthly(now) ? 'month' : now.date >= NOW + 7 ? 'calendar' : 'week'}` : left.length ? 'Next step' : 'Next', true, place],
    tick: [ticked ? 'Next' : 'Tick one to see', ticked, next],
    rhythm: ['Next', true, next],
    dump: sorted ? ['Add to my plan', true, next] : [sorting ? 'Sorting' : asNote ? 'Save my note' : 'Sort it', !!(dump.trim() || (asNote && head.trim())) && !sorting, sortIt],
    ready: [pages.includes('paywall') ? 'Looks good' : 'Save my plan', true, next],
  }[page];
  const blocks = { pick: 1, steps: 2, when: 3, tick: 4, rhythm: 5, dump: 6, ready: 6 }[page] ?? 0;

  const body = () => {
    if (page === 'welcome') return (
      <View style={{ flex: 1 }}>
        <Stack />
        <Title text={'Plan your day.\nClear your head.'} sub="Let's plan one real thing together." />
      </View>);
    if (page === 'pick') return (
      <>
        <Title text={'What do you want\nto make happen?'} sub="Pick one. We'll plan it right now." />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[['goal', 'A goal', 'You keep it going'], ['project', 'A project', 'You get to the finish']].map(([id, label, line], j) => {
            const on = mode === id;
            return (
              <Pop key={id} delay={150 + j * 70} style={{ flex: 1 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { if (!on) { setMode(id); setGoal(null); setPlaced([]); setSorted(null); } }} style={[s0.mode, on && { backgroundColor: '#FFFFFF', borderColor: OB_BLUE }]}>
                  <ModeArt mode={id} color={on ? CTA : OB_MUTED} />
                  <Text style={[s0.rowName, { fontSize: 18, marginTop: 8 }]}>{label}</Text>
                  <Text style={s0.rowSub}>{line}</Text>
                </Pressable>
              </Pop>
            );
          })}
        </View>
        <View key={mode} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
          {presets.current.filter((g) => g.mode === mode).map((g, j) => <Tile key={g.name} g={g} j={j} on={goal?.name === g.name} dim={!!goal && goal.name !== g.name} burst={burst} onPress={() => choose(g)} />)}
        </View>
        <View style={{ marginTop: 12 }}>
          <Field value={ownText} onChange={setOwnText} onSubmit={useOwn} label={`Type your own ${mode}`} placeholder="Or type your own">
            {goal?.own && goal.name.toLowerCase() === ownText.trim().toLowerCase() ? <View style={[s0.okSmall, { backgroundColor: goal.tone }]}><Icon d="check" color="#FFFFFF" size={18} w={3.5} /></View> : <Small label="Use it" tone={CTA} disabled={!ownText.trim()} onPress={useOwn} />}
          </Field>
        </View>
      </>);
    if (page === 'steps') return <StepsPage goal={goal} up={up} />;
    if (page === 'when') return <WhenPage goal={goal} up={up} cur={cur} setCur={setCur} placed={placed} burst={burst} tops={tops} />;
    if (page === 'tick') return <TickPage goal={goal} ticks={ticks} setTicks={setTicks} />;
    if (page === 'rhythm') return <RhythmPage goal={goal} />;
    if (page === 'dump') return <DumpPage dump={dump} setDump={setDump} sorted={sorted} sorting={sorting} example={example} asNote={asNote} setAsNote={setAsNote} head={head} setHead={setHead} />;
    return <ReadyPage plan={planOf(goal, sorted)} />;
  };

  return (
    <View style={{ flex: 1 }}>
      <Backdrop high={page !== 'welcome'} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 6 }}>
        <View style={s0.header}>
          <View style={{ width: 90, alignItems: 'flex-start' }}>{i > 0 && <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" onPress={() => go(i - 1)} style={s0.nav}><Icon d="back" color={OB_INK} size={15} /><Text style={s0.navText}>Back</Text></Pressable>}</View>
          <View style={{ flex: 1, alignItems: 'center' }}>{blocks > 0 && <Progress n={blocks} />}</View>
          <View style={{ width: 90, alignItems: 'flex-end' }}>{page === 'dump' && <Pressable hitSlop={10} accessibilityRole="button" onPress={skipDump} style={s0.nav}><Text style={s0.navText}>Skip</Text></Pressable>}</View>
        </View>
        <TypeScroll kav sv={sv} key={page} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26, flexGrow: 1 }}>
          <Enter dir={dir}>{body()}</Enter>
        </TypeScroll>
        <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 }}>
          <Bump on={foot[1]}><ObCta label={foot[0]} disabled={!foot[1]} onPress={foot[2]} bg={foot[1] ? CTA : 'rgba(255,255,255,0.8)'} fg={foot[1] ? '#FFFFFF' : OB_MUTED} style={[{ opacity: 1 }, !foot[1] && { borderWidth: 1, borderColor: '#FFFFFF' }]} /></Bump>
          {page === 'welcome' && onSignIn && <Pressable accessibilityRole="button" onPress={onSignIn} style={{ alignSelf: 'center', padding: 14 }}><Text style={s0.link}>Already a user? Sign in</Text></Pressable>}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const SHADOW = { shadowColor: '#0B1020', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } };
const s0 = StyleSheet.create({
  h1: { fontSize: 33, lineHeight: 39, fontWeight: '800', letterSpacing: -0.7, color: OB_INK },
  sub: { fontSize: 16.5, lineHeight: 23, fontWeight: '500', color: OB_INK, marginTop: 8 },
  link: { fontSize: 16, fontWeight: '700', color: OB_INK },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, ...SHADOW },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  name: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: OB_INK, flexShrink: 1 },
  tag: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { fontSize: 13.5, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 6 },
  line: { borderTopWidth: 1, borderColor: '#ECEEF3' },
  rowName: { fontSize: 16, fontWeight: '700', color: OB_INK },
  rowSub: { fontSize: 13.5, fontWeight: '500', color: OB_MUTED },
  part: { fontSize: 15, fontWeight: '500', color: OB_INK },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chipText: { fontSize: 15.5, fontWeight: '600', color: OB_INK },
  pill: { height: 32, borderRadius: 16, paddingHorizontal: 12, justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 20, backgroundColor: '#FFFFFF', paddingVertical: 5, paddingLeft: 16, paddingRight: 5 },
  inset: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: '#F1F3F7', paddingLeft: 12, paddingRight: 4, marginTop: 4 },
  input: { flex: 1, height: 44, fontSize: 16, fontWeight: '500', color: OB_INK },
  small: { height: 44, borderRadius: 16, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  okSmall: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dump: { minHeight: 120, fontSize: 18, lineHeight: 26, fontWeight: '500', color: OB_INK, textAlignVertical: 'top' },
  noteHead: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, color: OB_INK, height: 44, padding: 0, borderBottomWidth: 1, borderColor: '#ECEEF3', marginBottom: 8 },
  block: { height: 50, borderRadius: 15, marginTop: 7, ...SHADOW },
  mode: { minHeight: 108, borderRadius: 22, padding: 14, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
  tile: { height: 144, borderRadius: 24, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.66)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)', justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: 13 },
  tileText: { fontSize: 17, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2, color: OB_INK },
  ok: { position: 'absolute', right: 10, top: 10, width: 28, height: 28, borderRadius: 14, backgroundColor: CTA, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  dow: { fontSize: 12.5, fontWeight: '700', color: OB_MUTED },
  date: { width: 38, height: 38, borderRadius: 19, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  dateText: { fontSize: 15, fontWeight: '700' },
  ask: { fontSize: 15, fontWeight: '700', color: OB_INK },
  phone: { borderRadius: 28, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)', overflow: 'hidden', paddingBottom: 14 },
  seg: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: '#F1F3F7', marginBottom: 10 },
  segItem: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  snug: { minWidth: 0, flexGrow: 1, flexShrink: 1, paddingHorizontal: 4 },
  time: { height: 40, minWidth: 58, borderRadius: 14, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, height: 54 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.94)' },
  navText: { fontSize: 15, fontWeight: '700', color: OB_INK },
  prog: { width: 20, height: 10, borderRadius: 4 },
});
