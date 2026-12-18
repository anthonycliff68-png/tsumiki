// @ts-nocheck
// ponytail: ported from spike-washi.tsx (Frost look only), types later. Screens, sheets and look pieces for the Frost app.
import { Children, createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Dimensions, Easing, Image, Keyboard, KeyboardAvoidingView, LayoutAnimation, Linking, PanResponder, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { LIQUID_GLASS } from '@/components/GlassSurface';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import DateTimePicker from '@react-native-community/datetimepicker';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import { PRIVACY_URL, TERMS_URL } from '@/constants/brand';
import { display } from '@/theme';
import { dayNum, dt as fdt, wd as fwd } from '@/lib/frostDays';

const C = {
  bg: '#F5F3EE', sheet: '#F5F3EE', ink: '#1C1B19', muted: '#6B675F', accent: '#2F4A6D', seg: '#EAE6DE',
  line: '#E6E2D9', white: '#FFFFFF', edge: '#DDD7CB', on: '#FFFFFF', plan: '#C9D2DE', empty: '#EEEBE4', tint: '#DCE3EC',
  photo: '#1C1B19', over: '#6B675F', // text that sits on the page itself (titles, captions), not on a card
};
// Dark mountain look (?look=mountain): the live app's photo, dark glass cards, light buttons.
const LOOK = { dark: false, frost: false, mode: 'washi' };
const LIGHT_C = { ...C };
const DARK_C = { bg: '#0E0E12', sheet: '#0E0E12', ink: '#FFFDF9', muted: 'rgba(255,253,249,0.84)', accent: '#EDEBE6', seg: 'rgba(255,255,255,0.10)',
  line: 'rgba(255,255,255,0.12)', white: 'rgba(16,16,22,0.80)', edge: 'rgba(255,255,255,0.30)', on: '#16161A', plan: 'rgba(255,255,255,0.30)', empty: 'rgba(255,255,255,0.08)', tint: 'rgba(255,255,255,0.12)',
  photo: '#FFFDF9', over: '#FFFDF9' };
// Frost look (?look=frost, picked Dec 16): same photo, frosted white panels, dark ink, SF Pro, vivid goal colours.
const FROST_C = { bg: '#2A3140', sheet: '#F4F6FA', ink: '#15171D', muted: '#5F6472', accent: '#2F7BF6', seg: 'rgba(255,255,255,0.26)', line: 'rgba(20,24,34,0.08)',
  white: 'rgba(255,255,255,0.88)', edge: 'rgba(255,255,255,0.75)', on: '#FFFFFF', plan: '#C9D7F5', empty: 'rgba(20,24,34,0.06)', tint: 'rgba(234,243,255,0.92)',
  photo: '#FFFFFF', over: '#FFFFFF' };
const FROST_INK = ['#2F7BF6', '#FF7A1A', '#8A5CF6', '#12B76A', '#0FB5C9', '#F04438', '#F5A70A', '#9AA0AC'];
const ON_PHOTO = { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 1 } };
// Words that sit on the page itself, not on a card: white with a soft shadow in the photo looks (Dec 16).
const Over = ({ style, ...p }) => <T c={C.over} {...p} style={[(LOOK.dark || LOOK.frost) && ON_PHOTO, style]} />;
// A tab with nothing in it yet: a small looping drawing in the tab's dock colour, a headline, one line and one button (Dec 17).
const HK = 1.2; // heroes are drawn on a 120x80 grid, shown at 144x96
const TONE = { day: ['#2F7BF6', '#CFE0FB'], plans: ['#FF7A1A', '#FFD9BD'], rhythm: ['#12B76A', '#0B8A4F'], notes: ['#8A5CF6', '#E4DAFD'] };
function useStill() { // Reduce Motion on: nothing moves
  const [r, setR] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setR);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setR);
    return () => sub.remove();
  }, []);
  return r;
}
// 0 -> 1 -> 0 (yoyo) or 0 -> 1 again and again, on the native driver.
// ponytail: loops keep running while their tab is hidden (tabs stay mounted); cheap native transforms, pause on blur if it ever shows up in a profile
function useLoop(ms, still, yoyo = true) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) { v.setValue(0); return; }
    const go = (to, d, e) => Animated.timing(v, { toValue: to, duration: d, easing: e, useNativeDriver: true });
    const a = Animated.loop(yoyo ? Animated.sequence([go(1, ms / 2, Easing.inOut(Easing.sin)), go(0, ms / 2, Easing.inOut(Easing.sin))]) : go(1, ms, Easing.linear));
    a.start();
    return () => a.stop();
  }, [still]);
  return v;
}
const lerp = (v, a, b) => v.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
// One moving piece: its box (in grid units) is centred on the point it turns or grows around.
const Bit = ({ x = 0, y = 0, w = 120, h = 80, style, children }) => (
  <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x * HK, top: y * HK, width: w * HK, height: h * HK }, style]}>
    <Svg width={w * HK} height={h * HK} viewBox={`${x} ${y} ${w} ${h}`}>{children}</Svg>
  </Animated.View>
);
function HeroDay({ still }) {
  const [c, lt] = TONE.day, bob = useLoop(4000, still), ray = useLoop(3000, still);
  return (<>
    <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: 120 * HK, height: 80 * HK, transform: [{ translateY: lerp(bob, 0, -5 * HK) }] }}>
      <Bit x={8} y={0} w={104} h={104} style={{ opacity: lerp(ray, 1, 0.4), transform: [{ scale: lerp(ray, 1, 1.08) }] }}>
        <G stroke={c} strokeWidth={3} strokeLinecap="round"><Path d="M60 14V6M32 26l-6-6M88 26l6-6M20 50h-8M100 50h8" /></G>
      </Bit>
      <Bit><Circle cx={60} cy={52} r={26} fill={c} opacity={0.18} /><Circle cx={60} cy={52} r={17} fill={c} /></Bit>
    </Animated.View>
    <Bit><Path d="M0 80Q30 58 60 72T120 64V80Z" fill={lt} /></Bit>
  </>);
}
function HeroPlans({ still }) {
  const [c, lt] = TONE.plans, wave = useLoop(1600, still);
  return (<>
    <Bit><Path d="M10 80L60 26L110 80Z" fill={lt} /><Path d="M48 39L60 26L72 39L66 36L60 41L54 36Z" fill="#FFFFFF" /><Path d="M60 26V4" stroke={c} strokeWidth={3} strokeLinecap="round" /></Bit>
    <Bit x={40} y={0} w={42} h={22} style={{ transform: [{ scaleX: lerp(wave, 1, 0.85) }, { skewY: lerp(wave, '0deg', '-8deg') }] }}>
      <Path d="M61 5H82L76 11L82 17H61Z" fill={c} />
    </Bit>
  </>);
}
function HeroRhythm({ still }) {
  const [c, dk] = TONE.rhythm, rip = useLoop(2600, still, false), run = useLoop(2600, still, false);
  return (<>
    <Bit><Circle cx={60} cy={42} r={26} fill={c} opacity={0.12} /><Path d="M5 42H40L48 28L58 56L66 34L72 42H115" fill="none" stroke={c} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" /></Bit>
    <Bit x={25} y={7} w={70} h={70} style={{ opacity: lerp(rip, 0.6, 0), transform: [{ scale: lerp(rip, 0.6, 1.5) }] }}>
      <Circle cx={60} cy={42} r={26} fill="none" stroke={c} strokeWidth={3} />
    </Bit>
    {/* the dot runs the flat parts and hides over the beat */}
    <Bit x={0} y={37} w={10} h={10} style={{ opacity: run.interpolate({ inputRange: [0, 0.31, 0.34, 0.63, 0.66, 1], outputRange: [1, 1, 0, 0, 1, 1] }), transform: [{ translateX: lerp(run, 0, 110 * HK) }] }}>
      <Circle cx={5} cy={42} r={4} fill={dk} />
    </Bit>
  </>);
}
function HeroNotes({ still }) {
  const [c, lt] = TONE.notes, flt = useLoop(4000, still);
  return (<>
    <Bit><Rect x={34} y={20} width={50} height={58} rx={6} fill={lt} transform="rotate(-8 59 49)" /></Bit>
    <Bit x={33} y={10} w={60} h={68} style={{ transform: [{ translateY: lerp(flt, 0, -6 * HK) }, { rotate: lerp(flt, '-4deg', '2deg') }] }}>
      <Rect x={38} y={14} width={50} height={60} rx={6} fill="#FFFFFF" stroke={c} strokeWidth={2.5} />
      <Path d="M46 28H78M46 38H74M46 48H68" stroke={c} strokeWidth={2.5} strokeLinecap="round" opacity={0.7} />
    </Bit>
  </>);
}
const HERO = { day: HeroDay, plans: HeroPlans, rhythm: HeroRhythm, notes: HeroNotes };
function Empty({ kind, title, line, action, onPress, style, still }) {
  const calm = useStill() || still;
  const [c] = TONE[kind], Hero = HERO[kind];
  const pop = useRef(new Animated.Value(calm ? 1 : 0)).current, glow = useLoop(2400, calm, false);
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }).start(); }, []);
  return (
    <Animated.View style={[{ backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: C.edge, paddingVertical: 20, paddingHorizontal: 18, gap: 8, alignItems: 'center' },
      { opacity: pop, transform: [{ scale: lerp(pop, 0.94, 1) }] }, style]}>
      <View style={{ width: 120 * HK, height: 80 * HK, marginBottom: 6 }}><Hero still={calm} /></View>
      <T s={18} f="b" style={{ textAlign: 'center' }}>{title}</T>
      {!!line && <T s={14} c={C.muted} style={{ textAlign: 'center' }}>{line}</T>}
      {!!action && (
        <View style={{ marginTop: 10 }}>
          {!calm && <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 999, backgroundColor: c, opacity: lerp(glow, 0.35, 0), transform: [{ scaleX: lerp(glow, 1, 1.18) }, { scaleY: lerp(glow, 1, 1.6) }] }} />}
          <Pressable onPress={onPress} style={[st.pillBtn, { backgroundColor: c, paddingHorizontal: 18 }]}><T s={14} f="b" c={C.on}>{action}</T></Pressable>
        </View>
      )}
    </Animated.View>
  );
}
// Cards land one after another with a spring: from the side you tapped toward (dir 1 = right, -1 = left),
// or rising when a screen opens (dir 0). Picks up dir from SlideCtx unless given one.
const SlideCtx = createContext(0);
function Stagger({ dir, style, children }) {
  const ctx = useContext(SlideCtx);
  const d = useRef(dir ?? ctx).current;
  const kids = Children.toArray(children);
  const vals = useRef([]), ran = useRef(false);
  // JS driver on purpose: with the native driver the view tree keeps the starting opacity 0, and a tap that opened a
  // card mid entrance (a LayoutAnimation) put that 0 back for good: the month calendar vanished (Dec 18).
  // Once in, the animated style is dropped.
  const [still, setStill] = useState(false);
  while (vals.current.length < kids.length) vals.current.push(new Animated.Value(ran.current ? 1 : 0)); // added later: no entrance
  useEffect(() => {
    ran.current = true;
    Animated.stagger(45, vals.current.map((v) => Animated.spring(v, { toValue: 1, stiffness: 240, damping: 16, mass: 1, useNativeDriver: false }))).start(() => setStill(true));
  }, []);
  return (
    <View style={style}>
      {kids.map((k, i) => {
        const v = vals.current[i];
        return <Animated.View key={k.key ?? i} style={still ? null : { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [d ? { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [d * 44, 0] }) } : { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>{k}</Animated.View>;
      })}
    </View>
  );
}
// Which way a switch moved: 1 forward, -1 back, 0 first render.
const useDir = (val, order) => {
  const prev = useRef(val), dir = useRef(0);
  if (prev.current !== val) { dir.current = order.indexOf(val) < order.indexOf(prev.current) ? -1 : 1; prev.current = val; }
  return dir.current;
};
const DARK = { '#33465F': '#C9D6EA', '#1F3350': '#F4F2EE', '#F3F6FA': 'rgba(255,255,255,0.06)', '#F2F0EB': 'rgba(0,0,0,0.25)', '#B5AFA3': 'rgba(255,255,255,0.35)',
  '#D3CEC4': 'rgba(255,255,255,0.2)', '#EDEAE3': 'rgba(255,255,255,0.10)', '#7F93B0': 'rgba(255,255,255,0.55)', '#EEF2F7': 'rgba(255,255,255,0.10)',
  '#B9B3A7': 'rgba(255,255,255,0.45)', '#F6E3DF': 'rgba(232,96,60,0.20)' };
const L = (h) => (LOOK.dark && DARK[h]) || h;
const backdrop = require('../../assets/spike/mountain-hd.jpg'); // same photo as assets/backdrop.jpg at 2x the pixels, portrait crop
const F = { r: 'DMSans-Medium', x: 'DMSans-Regular', m: 'DMSans-Medium', b: 'DMSans-Bold', k: 'DMSans-Bold', d: 'Archivo-Condensed-Black' };
// Type roles: r/m Medium (body, never thin), b Bold (names, buttons), k small caps label, d condensed display.
// Bold at 26+ becomes display on its own: screen titles, sheet headings, the focus timer.
const ROLE = { k: { textTransform: 'uppercase', letterSpacing: 1.3 }, d: { letterSpacing: 0.3 } };
// &font= tries a curvier display face (iOS built-ins, nothing to download):
// rounded = SF Pro Rounded everywhere, serif = New York italic titles, script = Snell Roundhand titles.
const FONT = { v: '' };
const W = { r: '500', x: '400', m: '500', b: '700', k: '700', d: '900' };
const DISPLAY = {
  serif: { fontFamily: 'ui-serif', fontWeight: '700', fontStyle: 'italic', letterSpacing: -0.5 },
  script: { fontFamily: 'SnellRoundhand-Black', letterSpacing: 0 },
};
const T = ({ s = 14, f = 'r', c = C.ink, style, ...p }) => {
  if (f === 'b' && s >= 26) { f = 'd'; if (s < 60) s = Math.round(s * (FONT.v === 'script' ? 1.45 : FONT.v === 'sf' ? 1.35 : FONT.v ? 1.15 : 1.3)); }
  const face = FONT.v === 'sf' ? (f === 'd' ? { fontWeight: '800', letterSpacing: -0.8 } : { fontWeight: f === 'r' ? '500' : W[f] })
    : FONT.v === 'rounded' ? { fontFamily: 'ui-rounded', fontWeight: W[f] } : f === 'd' && DISPLAY[FONT.v] ? DISPLAY[FONT.v] : { fontFamily: F[f] };
  return <Text {...p} style={[{ fontSize: s, color: c }, ROLE[f], face, style]} />;
};

function Header({ kicker, title, right }) {
  return (
    <View style={st.header}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Image source={PW_ICON} style={{ width: 22, height: 22, borderRadius: 6 }} />
          <T s={11} f="k" c={LOOK.frost ? C.over : C.photo} style={[{ opacity: LOOK.frost ? 1 : 0.8 }, LOOK.frost && ON_PHOTO]}>{kicker}</T>
        </View>
        <T s={32} f="b" c={C.photo} style={[{ marginTop: 2 }, LOOK.frost && ON_PHOTO]}>{title}</T>
      </View>
      {right}
    </View>
  );
}

function Segment({ view, setView }) {
  return <Seg tone={creamTone('my')} opts={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} val={view} set={setView} />;
}

// The edge heading to the new spot springs fast, the other one slower: that lag is the stretch.
const LEAD = { stiffness: 420, damping: 26, mass: 1, useNativeDriver: false };
const POP = { stiffness: 380, damping: 11, mass: 1, useNativeDriver: true }; // check box, goal ring: same springy pop
const TRAIL = { stiffness: 190, damping: 18, mass: 1, useNativeDriver: false };
const stretch = (L, R, l, r, fwd) => Animated.parallel([
  Animated.spring(fwd ? R : L, { toValue: fwd ? r : l, ...LEAD }),
  Animated.spring(fwd ? L : R, { toValue: fwd ? l : r, ...TRAIL }),
]).start();

// Segmented switch with the dock's drop: springs and stretches between options.
// Exact fit: 1.5 outline + 4 gap, radius 16 outside so 10.5 inside keeps the corners parallel.
const SEG_PAD = 4, SEG_LINE = 1.5;
function Seg({ opts, val, set, tone }) {
  const idx = Math.max(0, opts.findIndex(([k]) => k === val));
  const [w, setW] = useState(0);
  const iw = (w - SEG_LINE * 2 - SEG_PAD * 2 - SEG_PAD * (opts.length - 1)) / opts.length;
  const edge = (i) => [SEG_PAD + i * (iw + SEG_PAD), SEG_PAD + i * (iw + SEG_PAD) + iw];
  const L = useRef(new Animated.Value(0)).current;
  const R = useRef(new Animated.Value(0)).current;
  const prev = useRef(null);
  useEffect(() => { if (w) { const [l, r] = edge(idx); L.setValue(l); R.setValue(r); prev.current = idx; } }, [w]);
  useEffect(() => { if (w && prev.current !== idx) { const [l, r] = edge(idx); stretch(L, R, l, r, idx > prev.current); prev.current = idx; } }, [idx]);
  return (
    <View style={st.seg} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && <Animated.View pointerEvents="none" style={{ position: 'absolute', top: SEG_PAD, bottom: SEG_PAD, left: L, width: Animated.subtract(R, L), borderRadius: 16 - SEG_LINE - SEG_PAD, backgroundColor: rgba(CREAM, 0.88), borderWidth: 1, borderColor: C.edge }} />}
      {opts.map(([k, label], i) => (
        <Pressable key={k} onPress={() => set(k)} style={st.segItem}>
          <T s={13} f={i === idx ? 'b' : 'r'} c={i === idx ? tone : LOOK.frost || LOOK.dark ? C.photo : C.muted}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/* ---------- Notes ---------- */
const easeNext = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
// Round 4: what you add pops into its list with a bounce, rows below spring into their new slots, deletes fade out.
const springNext = (grow = 'scaleXY') => LayoutAnimation.configureNext({ duration: 420, create: { type: 'spring', springDamping: 0.72, property: grow }, update: { type: 'spring', springDamping: 0.72 }, delete: { type: 'easeOut', property: 'opacity', duration: 200 } });
// Open/close that swaps a whole card: size springs, but nothing fades in or out. On Fabric a fade cut short by a
// second quick tap can leave the new card stuck at opacity 0 (the "card vanished" bug, Dec 18).
const foldNext = () => LayoutAnimation.configureNext({ duration: 380, update: { type: 'spring', springDamping: 0.78 } });
// A count that changed hops up and settles back with a bounce.
function Tick({ v, children }) {
  const s = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    s.setValue(0); Animated.spring(s, { toValue: 1, stiffness: 260, damping: 9, mass: 1, useNativeDriver: true }).start();
  }, [v]);
  return <Animated.View style={{ transform: [{ translateY: s.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }, { scale: s.interpolate({ inputRange: [0, 1], outputRange: [1.3, 1] }) }] }}>{children}</Animated.View>;
}
// Swipe left: a trash button. Tap it: it turns into the confirm. Tap again: gone.
// A choice that gives a little: it sinks while pressed and bounces as it turns on. Transform only (native driver,
// no opacity), so a LayoutAnimation running at the same time can't leave it stuck (Dec 18).
const APress = Animated.createAnimatedComponent(Pressable);
function Pick({ on = false, onPress, style, children }) {
  const s = useRef(new Animated.Value(1)).current, was = useRef(on);
  useEffect(() => { if (on && !was.current) { s.setValue(0.86); Animated.spring(s, { toValue: 1, stiffness: 300, damping: 11, mass: 1, useNativeDriver: true }).start(); } was.current = on; }, [on]);
  const to = (v) => Animated.spring(s, { toValue: v, stiffness: 420, damping: 24, mass: 1, useNativeDriver: true }).start();
  return <APress onPress={onPress} onPressIn={() => to(0.93)} onPressOut={() => to(1)} style={[style, { transform: [{ scale: s }] }]}>{children}</APress>;
}
// Slides down into place as it mounts. JS driver, same reason as Stagger: it mounts inside a LayoutAnimation.
function Drop({ style, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, stiffness: 220, damping: 20, mass: 1, useNativeDriver: false }).start(); }, []);
  return <Animated.View style={[style, { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}>{children}</Animated.View>;
}
function SwipeRow({ onDelete, label = 'Confirm\ndelete', style, children }) {
  const ref = useRef(null);
  const [sure, setSure] = useState(false);
  return (
    <Swipeable ref={ref} friction={1.4} rightThreshold={36} overshootRight={false} containerStyle={style} onSwipeableClose={() => setSure(false)}
      renderRightActions={() => (
        <Pressable onPress={() => { if (!sure) return setSure(true); springNext(); onDelete(); }} style={[st.trash, sure && { backgroundColor: MISS }]}>
          {sure ? <T s={12} f="b" c={C.on} style={{ textAlign: 'center' }}>{label}</T>
            : <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={MISS} strokeWidth={1.8}><Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></Svg>}
        </Pressable>
      )}>
      {children}
    </Swipeable>
  );
}

// A sheet springs up over a dimmed screen and sinks away when closed. It keeps its last content
// while it leaves, so every way of closing (Save, Cancel, Delete after its alert) animates.
// Drag it down by its top (grabber and header) to close; a short drag springs back.
function Sheet({ show, onDim, bg = C.sheet, children }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const a = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const top = insets.top + 10;
  const pan = useRef(null);
  pan.current = PanResponder.create({ // ponytail: top 90pt only, so it never fights the sheet's own scrolling
    onMoveShouldSetPanResponder: (_, g) => g.y0 < top + 90 && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => (g.dy > 120 || g.vy > 0.8 ? onDim() : Animated.spring(drag, { toValue: 0, stiffness: 260, damping: 18, mass: 1, useNativeDriver: true }).start()),
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, stiffness: 260, damping: 18, mass: 1, useNativeDriver: true }).start(),
  });
  const last = useRef(null);
  const [on, setOn] = useState(false);
  if (show) last.current = children;
  useEffect(() => {
    if (show) { setOn(true); drag.setValue(0); Animated.spring(a, { toValue: 1, stiffness: 220, damping: 22, mass: 1, useNativeDriver: true }).start(); }
    else if (on) Animated.timing(a, { toValue: 0, duration: 260, useNativeDriver: true }).start(({ finished }) => finished && setOn(false));
  }, [show]);
  if (!show && !on) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={show ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,8,10,0.42)',
        opacity: Animated.multiply(a.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), drag.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' })) }]}>
        <Pressable style={{ flex: 1 }} onPress={onDim} />
      </Animated.View>
      {/* runs 60pt past the bottom so the overshoot never shows a gap */}
      <Animated.View {...pan.current.panHandlers} style={{ position: 'absolute', left: 0, right: 0, top, bottom: -60, backgroundColor: bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden',
        transform: [{ translateY: Animated.add(a.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag) }] }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 60 }}>{last.current}</View>
        <View pointerEvents="none" style={{ position: 'absolute', top: 7, alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: bg === C.sheet ? 'rgba(20,20,30,0.18)' : 'rgba(255,255,255,0.45)' }} />
      </Animated.View>
    </View>
  );
}

function NoteSheet({ note, onClose, onSave, onDelete }) {
  const [title, setTitle] = useState(note?.title ?? '');
  const [parts, setParts] = useState(note?.parts?.length ? note.parts : [{ h: '', b: '' }]);
  const upd = (i, x) => setParts((ps) => ps.map((v, j) => (j === i ? { ...v, ...x } : v)));
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.sheet }]}>
      <View style={[st.flowTop, { paddingTop: 22, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.edge }]}>
        <Pressable onPress={onClose} hitSlop={10}><T s={15} c={C.muted}>Cancel</T></Pressable>
        <T s={15} f="b">{note ? 'Note' : 'New note'}</T>
        <Pressable onPress={() => onSave({ ...note, title: title.trim() || 'Untitled', parts: parts.filter((x) => x.h.trim() || x.b.trim()) })} hitSlop={10}><T s={15} f="b" c={C.accent}>Save</T></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 320 }} keyboardShouldPersistTaps="handled">
        <TextInput value={title} onChangeText={setTitle} placeholder="Title" autoFocus={!note} placeholderTextColor={C.muted} style={{ fontWeight: '700', fontSize: 28, color: C.ink, padding: 0 }} />
        {parts.map((x, i) => (
          <View key={i} style={{ marginTop: 22, gap: 6 }}>
            <TextInput value={x.h} onChangeText={(v) => upd(i, { h: v })} autoFocus={i > 0 && !x.h && !x.b} placeholder="Heading" placeholderTextColor={C.muted} style={{ fontWeight: '700', fontSize: 18, color: C.ink, padding: 0 }} />
            <TextInput value={x.b} onChangeText={(v) => upd(i, { b: v })} placeholder="Write under it" multiline placeholderTextColor={C.muted} style={{ fontWeight: '500', fontSize: 16, lineHeight: 24, color: C.ink, padding: 0, minHeight: 48 }} />
          </View>
        ))}
        <Pressable onPress={() => setParts((ps) => [...ps, { h: '', b: '' }])} style={[st.miniBtn, { alignSelf: 'flex-start', marginTop: 18 }]}><T s={13} f="b" c={C.accent}>+ Heading</T></Pressable>
        {!!note && <Pressable onPress={onDelete} style={{ marginTop: 40, alignItems: 'center' }}><T s={14} f="m" c={MISS}>Delete note</T></Pressable>}
      </ScrollView>
    </View>
  );
}

function Notes({ notes, onOpen, onDelete, folders, onDeleteFolder, onDump }) {
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: DOCK_SPACE }}>
      <Header kicker="Get it out of your head" title="Notes" right={
        <Pressable onPress={() => onOpen(null)} style={[st.pillBtn, { marginBottom: 4 }]}><T s={13} f="b" c={C.on}>+ Write</T></Pressable>} />
      <Stagger>
      {/* The brain dump: type or talk, and it sorts into to-dos, habits and notes */}
      <Pressable onPress={onDump} style={st.input}>
        <T s={15} c={C.muted} style={{ flex: 1 }}>Dump anything on your mind…</T>
        <View style={st.mic}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={C.on} strokeWidth={1.8}><Rect x={9} y={3} width={6} height={11} rx={3} /><Path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Svg>
        </View>
      </Pressable>
      <View style={{ paddingHorizontal: 24, paddingTop: 16, gap: 8 }}>
        {folders.length > 0 && <>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Over s={12} f="k">Folders</Over>
          {folders.length > 0 && <Over s={12}>Swipe left to delete</Over>}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {folders.map(([n, c]) => (
            <SwipeRow key={n} style={{ width: '48.8%' }} onDelete={() => onDeleteFolder(n, c)} label={'Folder only.\nNotes stay'}>
              <View style={[st.folder, { width: '100%' }]}><T s={14} f="m">{n}</T><T s={12} c={C.muted}>{c} note{c === 1 ? '' : 's'}</T></View>
            </SwipeRow>
          ))}
        </View>
        </>}
        {notes.length > 0 ? <Over s={12} f="k" style={{ marginTop: 8 }}>Recent</Over>
          : <Empty kind="notes" title="Clear your head" line="Write a note, or dump it all above." action="+ Write a note" onPress={() => onOpen(null)} />}
        {notes.map((x, i) => {
          const heads = x.parts.filter((v) => v.h.trim()).map((v) => v.h);
          return (
            <View key={x.id} style={{ gap: 6 }}>
              {x.day !== notes[i - 1]?.day && <Over s={12}>{x.day}</Over>}
              <SwipeRow onDelete={() => onDelete(x)}>
                <Pressable onPress={() => onOpen(x)} style={st.note}>
                  <T s={14} f="m">{x.title}</T>
                  {heads.length > 0 && <T s={12} f="m" c={C.accent} numberOfLines={1}>{heads.join(' · ')}</T>}
                  <T s={12} c={C.muted} numberOfLines={1}>{x.parts[0]?.b || ' '}</T>
                </Pressable>
              </SwipeRow>
            </View>
          );
        })}
      </View>
      </Stagger>
    </ScrollView>
  );
}

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const KIND_LABEL = { Finish: 'Project', Number: 'Reach a number', 'Keep up': 'Keep up' };
const Kind = ({ k }) => (
  <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: k === 'Keep up' ? C.seg : C.tint }}>
    <T s={11} f="b" c={k === 'Keep up' ? C.muted : C.accent}>{KIND_LABEL[k]}</T>
  </View>
);

function LogBox({ g, onLog }) {
  const [v, setV] = useState('');
  const [open, setOpen] = useState(false);
  const down = g.target < g.start;
  const add = () => { const n = parseFloat(v.replace(/[^\d.]/g, '')); if (n > 0) { onLog(n); setV(''); setOpen(false); } };
  return (
    <View style={{ gap: 6 }}>
      {open ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput autoFocus value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder={down ? `Today's number${g.unit ? ` (${g.unit})` : ''}` : g.unit === '$' ? '$200' : `How many ${g.unit}`.trim()}
            placeholderTextColor={C.muted} style={[st.numField, { flex: 1 }]} />
          <Pressable onPress={add} style={[st.pillBtn, { height: 42 }]}><T s={14} f="b" c={C.on}>Add</T></Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setOpen(true)} style={st.logBtn}><T s={14} f="b" c={C.accent}>+ Log</T></Pressable>
      )}
      {g.log.slice(0, 3).map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T s={12} c={C.muted}>{l.d}</T><T s={12} c={C.muted}>{down ? '' : '+'}{fmt(l.n, g.unit)}</T>
        </View>
      ))}
    </View>
  );
}

const Label = ({ children, right }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}>
    <T s={12} f="k" c={C.muted}>{children}</T>
    {right ? <T s={12} c={C.muted}>{right}</T> : null}
  </View>
);

/* ---------- New goal flow (Dec 15, round 3): your own date, add habits + to-dos, labeled scheduling, plan week by week ---------- */
// Spike week is Mon Dec 7 to Sun Dec 13, today = Tue (index 1).
const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LEN = { '15m': '15 min', '30m': '30 min', '45m': '45 min', '1h': '1 hour', '90m': '1 hr 30 min', '120m': '2 hours' };
const lenMin = (k) => (k.endsWith('h') ? +k.slice(0, -1) * 60 : parseInt(k, 10));
const lenTxt = (k) => LEN[k] || (({ h, m }) => [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' '))({ h: Math.floor(lenMin(k) / 60), m: lenMin(k) % 60 });
const PART = { Morning: ['Morn', 600], Afternoon: ['Aft', 840], Evening: ['Eve', 1140], Anytime: ['Any', 1440] };
const D7 = (...on) => DN.map((_, i) => (on.includes(i) ? 1 : 0));
// A habit comes back every week: set days, or freq = N times a week on any days.
// A to-do is done once: one day this week, or no day = at your own pace.
// A monthly step (every: 'month') repeats on day-of-month dom (1-31 or 'last'), or dom 0 = any day that month.
const mk = (id, name, type, days, when = 'Anytime', at = '6:00 pm', len = '30m', on = true, freq = 0, every = 'week', dom = 1) => ({ id, name, type, days, when, at, len, on, freq, every, dom });
const free = (s) => !s.date && !s.days.some(Boolean);
const monthly = (s) => s.type === 'habit' && s.every === 'month';
const anyDays = (s) => s.type === 'habit' && !monthly(s) && s.freq > 0;
const ownPace = (s) => anyDays(s) || (s.type === 'todo' && free(s)) || (monthly(s) && !s.dom);
const ord = (n) => (n === 'last' ? 'last day' : n + ([11, 12, 13].includes(n) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'));
const IDEAS = {
  run: [mk('run', 'Run, easy 3 km', 'habit', D7(1, 3, 5), 'time', '6:00 pm'), mk('stretch', 'Stretch after each run', 'habit', D7(1, 3, 5), 'Evening', '6:30 pm', '15m', false),
    mk('signup', 'Sign up for the race', 'todo', D7(1), 'time', '8:30 pm', '15m'), mk('shoes', 'Buy running shoes', 'todo', D7(2)), mk('plan', 'Pick a training plan', 'todo', D7())],
  save: [mk('move', 'Move $100 to savings', 'habit', D7(), 'Morning', '6:00 pm', '30m', true, 0, 'month', 1), mk('subs', 'Cancel unused subscriptions', 'todo', D7(2), 'Evening'), mk('sell', 'Sell old stuff', 'todo', D7())],
  meditate: [mk('sit', 'Meditate 10 min', 'habit', D7(0, 1, 2, 3, 4), 'time', '7:00 am', '15m'), mk('app', 'Pick a meditation app', 'todo', D7())],
};
const EXAMPLES = ['Run a half marathon', 'Save $5,000', 'Meditate'];
const KINDS = [['Finish', 'Finish it', 'Done when the steps are done.'], ['Number', 'Reach a number', 'Log amounts toward a target.'], ['Keep up', 'Keep it up', 'Count the days you keep it.']];

// ponytail: keyword guess from the name; the user's own kind pick always wins.
function guess(name) {
  const n = name.toLowerCase();
  const ideas = /run|marathon|\b\d+k\b/.test(n) ? 'run' : /save|\$|money/.test(n) ? 'save' : /meditat/.test(n) ? 'meditate' : null;
  const num = name.match(/(\$)?\s?(\d[\d,]*(?:\.\d+)?)\s*([a-z]+)?/i);
  if (num && !/\b\d+k\b|marathon/.test(n)) return { kind: 'Number', target: num[2].replace(/,/g, ''), unit: num[1] ? '$' : num[3] || '', ideas };
  if (/every|daily|meditat|journal|stretch/.test(n)) return { kind: 'Keep up', ideas };
  return { kind: 'Finish', ideas };
}
const commas = (n) => { const [i, d] = String(Math.round(n * 10) / 10).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? `.${d}` : ''); };
const fmt = (n, unit) => (unit === '$' ? `$${commas(n)}` : `${commas(n)}${unit ? ` ${unit}` : ''}`);
function numberize(g) {
  if (g.kind !== 'Number') return g;
  if (g.target < g.start) {
    const now = g.log[0]?.n ?? g.start;
    const pct = Math.max(0, Math.min(1, (g.start - now) / (g.start - g.target)));
    return { ...g, pct, note: `${fmt(now, g.unit)} now · ${fmt(Math.max(0, now - g.target), g.unit)} to go` };
  }
  const total = g.start + g.log.reduce((a, l) => a + l.n, 0);
  const pct = Math.min(1, total / g.target);
  return { ...g, pct, note: `${fmt(total, g.unit)} of ${fmt(g.target, g.unit)} · ${Math.round(pct * 100)}%` };
}
const longDate = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const shortDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const yDate = (d) => (d.getFullYear() === new Date().getFullYear() ? shortDate(d) : `${shortDate(d)}, ${d.getFullYear()}`);
const toAt = (d) => `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
const fromAt = (at) => { const [h, m, ap] = at.split(/[: ]/); return new Date(2026, 11, 8, (+h % 12) + (ap === 'pm' ? 12 : 0), +m); };

const dateOf = (i) => (WK + i === NOW ? 'Today' : `${DN[i]} ${dt(WK + i).getDate()}`);
const timeTxt = (s) => (s.when === 'time' ? `at ${s.at}, ${lenTxt(s.len)}` : s.when === 'Anytime' ? '' : `in the ${s.when.toLowerCase()}`);
function summary(s) {
  let where;
  if (s.type === 'todo') where = free(s) ? 'Own pace, no set day' : s.date ? (s.date === NOW ? 'Today' : longDate(dt(s.date))) : dateOf(s.days.indexOf(1));
  else if (monthly(s)) where = s.dom ? `Monthly on the ${ord(s.dom)}` : 'Monthly, any day, my pace';
  else if (anyDays(s)) where = s.freq === 7 ? 'Every day' : `${s.freq}x a week, any days`;
  else {
    const n = s.days.filter(Boolean).length;
    where = n === 0 ? 'Pick days' : n === 7 ? 'Every day' : s.days.join('') === '1111100' ? 'Weekdays' : DN.filter((_, i) => s.days[i]).join(', ');
  }
  return [where, !(ownPace(s) && !anyDays(s)) && timeTxt(s)].filter(Boolean).join(', ');
}
function slot(s) { // [label for the time column, minutes for sorting]
  if (s.when !== 'time') return PART[s.when];
  const [h, m] = s.at.split(/[: ]/);
  return [`${h}:${m}`, ((+h % 12) + (s.at.endsWith('pm') ? 12 : 0)) * 60 + +m];
}
const onDay = (s, i) => (monthly(s) ? s.dom === dt(WK + i).getDate() : !anyDays(s) && !!s.days[i]);

/* ---------- Round 6 (Dec 15): goals own their habits + to-dos; My Day, Week and Month are worked out from them ---------- */
// A day is its date number in December 2026: 0 = Nov 30, 8 = today (Tue), 32 = Jan 1. dt() turns it into a Date.
// Real day numbers (frostDays): NOW = today, WK = this week's Monday, MS/ME = first/last day of this month. Set by the store.
let NOW = 0, WK = 0, MS = 0, ME = 0;
function setNow(n) { NOW = n; WK = n - fwd(n); const d = fdt(n); MS = n - d.getDate() + 1; ME = MS + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - 1; }
const dt = fdt;
const num = (d) => dayNum(d.toLocaleDateString('en-CA'));
const wd = fwd;
const SINCE = () => Array.from({ length: NOW - MS + 1 }, (_, i) => MS + i); // this month up to today
const WEEKN = () => Array.from({ length: 7 }, (_, i) => WK + i); // this week, Mon to Sun
const monName = (n, month = 'short') => dt(n).toLocaleDateString('en-US', { month });
// [light fill, strong]. A goal picks one; its habits and to-dos wear it everywhere.
const PALETTE = [['#DCE6F2', '#2F4A6D'], ['#F5E2CC', '#C27A3E'], ['#E7E1F1', '#7A68A6'], ['#DCEBDB', '#5A8A5A'], ['#D6ECE7', '#3D877A'], ['#F3DADA', '#B0574F'], ['#F1E9C6', '#9A8226'], ['#E3E4EA', '#5E6170']];
const SAND = ['#EEEBE4', '#B5AFA3']; // habits and to-dos that aren't part of a goal
const LIGHT_P = PALETTE.map((p) => [...p]).concat([[...SAND]]);
const DARK_INK = ['#5B9BFF', '#FF8E3C', '#A48DFF', '#2FD69A', '#2FD0E6', '#FF6A45', '#FFC53D', '#B8BCCA']; // Dec 16: brighter so content beats the photo
const ALL = D7(0, 1, 2, 3, 4, 5, 6);
const td = (date, name, at = '9:00 am', len = '30m') => ({ ...mk(`${name}-${date}`, name, 'todo', date >= WK && date < WK + 7 ? D7(date - WK) : D7(), 'time', at, len), date });
const hb = (id, name, days, at, len = '30m') => mk(id, name, 'habit', days, 'time', at, len);
// ponytail: fake history. Past days are about 80% checked, today matches the old mock. A tap overrides it.
const FRESH = { on: true }; // Dec 16: after onboarding nothing is checked yet, so no fake history
const isDone = (checks, key) => !!checks[key];
const occurs = (s, n) => s.on && !(s.from > n) && !(s.until < n) && !s.skip?.includes(n) && (s.only ? s.only === n : s.type === 'todo' ? s.date === n
  : monthly(s) ? (s.dom === 'last' ? dt(n + 1).getDate() === 1 : dt(n).getDate() === s.dom) : !anyDays(s) && !!s.days[wd(n)]);
const daily = (s) => s.type === 'habit' && !monthly(s) && !anyDays(s) && s.days.every(Boolean);
const toneOf = (g, s) => (g ? PALETTE[g.color] : s?.color != null ? PALETTE[s.color] : SAND);
function itemsOn(goals, loose, n) {
  return [...goals.flatMap((g) => g.steps.map((s) => [s, g])), ...loose.map((s) => [s, null])]
    .filter(([s]) => occurs(s, n))
    .map(([s, g]) => { const [t, min] = slot(s); return { key: `${n}|${s.id}`, s, g, t, min }; })
    .sort((a, b) => a.min - b.min);
}
const tally = (keys, checks) => [keys.filter((k) => isDone(checks, k)).length, keys.length];
const dayTally = (xs, checks) => ({ h: tally(xs.filter((i) => i.s.type === 'habit').map((i) => i.key), checks), t: tally(xs.filter((i) => i.s.type === 'todo').map((i) => i.key), checks) });
// Whole goal: habit check-ins this month to today, and every to-do it has.
function goalTally(g, checks) {
  const hab = SINCE().flatMap((n) => g.steps.filter((s) => s.type === 'habit' && occurs(s, n)).map((s) => `${n}|${s.id}`));
  const tds = g.steps.filter((s) => s.on && s.type === 'todo').map((s) => `${s.date ?? 'pace'}|${s.id}`);
  return { h: tally(hab, checks), t: tally(tds, checks) };
}
const metaOf = (g) => (g.kind === 'Keep up' ? (g.until ? `Until ${shortDate(g.until)}` : 'No end') : g.by ? `By ${shortDate(g.by)}` : 'No date');
const MISS = '#9C4A3F';

// Outer ring = habits, inner ring = to-dos. One kind only -> one ring.
function Ring({ h = [0, 0], t = [0, 0], tone, size = 46, pct = false }) {
  const arcs = [[...h, 0], [...t, 1]].filter(([, b]) => b);
  const c = size / 2;
  const w = size > 50 ? 6 : 5;
  const [a0, b0] = arcs.reduce((x, [a, b]) => [x[0] + a, x[1] + b], [0, 0]);
  const sc = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    sc.setValue(0.8); Animated.spring(sc, { toValue: 1, ...POP }).start();
  }, [a0]);
  return (
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ scale: sc }] }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {arcs.map(([a, b, todo], k) => {
          const r = c - w / 2 - k * (w + 2);
          const L = 2 * Math.PI * r;
          const rot = `rotate(-90 ${c} ${c})`;
          // ponytail: to-dos in pieces up to 24; past that a piece is too small to see, so it falls back to a plain ring
          const pieces = todo && b <= 24 && Number.isInteger(a);
          const P = L / b, gap = Math.min(3, P * 0.35);
          return (
            <G key={k}>
              <Circle cx={c} cy={c} r={r} stroke={tone[0]} strokeWidth={w} fill="none" strokeDasharray={pieces ? `${P - gap} ${gap}` : undefined} transform={rot} />
              {a > 0 && <Circle cx={c} cy={c} r={r} stroke={tone[1]} strokeWidth={w} fill="none" transform={rot}
                strokeDasharray={pieces ? `${Array.from({ length: a }, () => `${P - gap} ${gap}`).join(' ')} 0 ${L}` : `${(L * a) / b} ${L}`} strokeLinecap={pieces ? 'butt' : 'round'} />}
            </G>
          );
        })}
      </Svg>
      {pct && <T s={12} f="b" c={tone[1]}>{b0 ? Math.round((100 * a0) / b0) : 0}%</T>}
    </Animated.View>
  );
}

// ‹ Tue, Dec 8 ›  plus a Today button once you've moved away.
function Stepper({ view, n, setN }) {
  const d = dt(n);
  const mon = n - wd(n);
  const label = view === 'day' ? (n === NOW ? `Today, ${shortDate(d)}` : longDate(d)) : view === 'week' ? `${shortDate(dt(mon))} – ${shortDate(dt(mon + 6))}` : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const here = view === 'day' ? n === NOW : view === 'week' ? mon === NOW - wd(NOW) : d.getMonth() === dt(NOW).getMonth() && d.getFullYear() === dt(NOW).getFullYear();
  const move = (k) => setN(view === 'day' ? n + k : view === 'week' ? n + 7 * k : num(new Date(d.getFullYear(), d.getMonth() + k, 1)));
  return (
    <View style={{ marginTop: 12, marginHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable onPress={() => move(-1)} hitSlop={8} style={st.stepBtn}><T s={20} c={C.ink}>‹</T></Pressable>
      <Stagger key={label} style={{ flex: 1 }}><T s={15} f="b" c={C.photo} style={[{ textAlign: 'center' }, LOOK.frost && ON_PHOTO]}>{label}</T></Stagger>
      <Pressable onPress={() => move(1)} hitSlop={8} style={st.stepBtn}><T s={20} c={C.ink}>›</T></Pressable>
      {!here && <Pressable onPress={() => setN(NOW)} style={[st.notesPill, { marginBottom: 0, height: 40 }]}><T s={12} f="b" c={C.accent}>Today</T></Pressable>}
    </View>
  );
}

/* ---------- Day ---------- */
// Check box: pops and shows a tick when it gets checked.
function Box({ done, tone, round = false, size = 16 }) {
  const sc = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (done) { sc.setValue(0.35); Animated.spring(sc, { toValue: 1, ...POP }).start(); }
  }, [done]);
  return (
    <Animated.View style={[st.dot, { width: size, height: size, borderRadius: round ? size / 2 : 4, borderColor: tone, alignItems: 'center', justifyContent: 'center', transform: [{ scale: sc }] }, done && { backgroundColor: tone }]}>
      {done && <T s={Math.round(size * 0.62)} f="b" c={C.on} style={{ lineHeight: size }}>✓</T>}
    </Animated.View>
  );
}

// Checking a row: a wash of its goal colour sweeps left to right behind it, then fades.
function Sweep({ on, color, children }) {
  const w = useRef(new Animated.Value(0)).current; // 0..1 how far across
  const o = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!on) return;
    w.setValue(0); o.setValue(0.3);
    Animated.parallel([
      Animated.spring(w, { toValue: 1, stiffness: 170, damping: 20, useNativeDriver: true }),
      Animated.sequence([Animated.delay(380), Animated.timing(o, { toValue: 0, duration: 520, useNativeDriver: true })]),
    ]).start();
  }, [on]);
  return (
    <View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -10, right: -10, top: 2, bottom: 2, borderRadius: 12, backgroundColor: color, opacity: o, transformOrigin: 'left', transform: [{ scaleX: w }] }} />
      {children}
    </View>
  );
}

// "5 of 9 done": a bar on the page that springs forward with each check.
function DayBar({ done, total }) {
  const f = useRef(new Animated.Value(total ? done / total : 0)).current;
  useEffect(() => { Animated.spring(f, { toValue: total ? done / total : 0, stiffness: 200, damping: 14, useNativeDriver: true }).start(); }, [done, total]);
  if (!total) return null;
  return (
    <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: LOOK.frost ? 'rgba(255,255,255,0.35)' : C.empty, overflow: 'hidden' }}>
        <Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: LOOK.frost ? '#FFFFFF' : C.accent, transformOrigin: 'left', transform: [{ scaleX: f }] }} />
      </View>
      <Tick v={done * 1000 + total}><T s={12} f="b" c={C.photo} style={LOOK.frost && ON_PHOTO}>{done} of {total} done</T></Tick>
    </View>
  );
}

// A line that springs across the name when it gets checked, and pulls back when unchecked.
function Strike({ on, color, children }) {
  const s = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(s, { toValue: on ? 1 : 0, stiffness: 260, damping: 20, useNativeDriver: true }).start(); }, [on]);
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
      {children}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: LOOK.frost ? 2 : 1.5, borderRadius: 1, backgroundColor: color, transformOrigin: 'left', transform: [{ scaleX: s }] }} />
    </View>
  );
}

// Bounces up above the dock, slides away after a few seconds (or on ×).
function Toast({ toast, stale, bottom, onClose, onWeek, onUndo }) {
  const y = useRef(new Animated.Value(160)).current;
  const gone = useRef(false);
  const away = () => { if (gone.current) return; gone.current = true; Animated.timing(y, { toValue: 180, duration: 220, useNativeDriver: true }).start(onClose); };
  useEffect(() => {
    Animated.spring(y, { toValue: 0, stiffness: 260, damping: 13, useNativeDriver: true }).start();
    const t = setTimeout(away, 3800);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (stale) away(); }, [stale]);
  const soft = LOOK.dark ? '#6B675F' : '#B9B3A7';
  return (
    <Animated.View pointerEvents="box-none" style={[st.toast, { position: 'absolute', left: 0, right: 0, bottom, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, transform: [{ translateY: y }] }]}>
      <View pointerEvents="none" style={{ flex: 1, gap: 2 }}>{/* taps on the words fall through to the list; only Undo and × catch */}
        <T s={14} f="b" c={C.on} numberOfLines={1}>{toast.title}</T>
        <T s={12} c={soft}>{toast.sub}</T>
      </View>
      {toast.week && <Pressable onPress={onWeek} hitSlop={8}><T s={13} f="b" c={C.plan}>See week</T></Pressable>}
      {toast.undo && onUndo && <Pressable onPress={() => { onUndo(); away(); }} hitSlop={8}><T s={13} f="b" c={C.plan}>Undo</T></Pressable>}
      <Pressable onPress={away} hitSlop={12}><T s={18} c={soft}>×</T></Pressable>
    </Animated.View>
  );
}

const hm = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`;
// Subtasks you can fix in place (Dec 16, edit from anywhere): tap the box to check one, tap the name to retype it
// (clear it to delete), hold ≡ and drag to reorder, swipe left to delete (or tap × where there is room).
function SubList({ subs, tone, onChange, onLock, x: cross, pad = 53, h = 34, fs = 13, size = 14, line }) {
  const [edit, setEdit] = useState(null); // sub id being retyped
  const live = useRef(null);
  const [text, setText] = useState('');
  const [held, setHeld] = useState(null);
  const dy = useRef(new Animated.Value(0)).current;
  const me = useRef(null);
  me.current = { subs, onChange, onLock };
  const pans = useRef({}).current; // one per sub, made once, so a re-render mid-drag keeps the gesture
  const pan = (id) => pans[id] || (pans[id] = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { me.current.onLock?.(true); dy.setValue(0); setHeld(id); },
    onPanResponderMove: (_, g) => dy.setValue(g.dy),
    onPanResponderRelease: (_, g) => drop(id, g.dy),
    onPanResponderTerminate: (_, g) => drop(id, g.dy),
  }));
  const drop = (id, d) => {
    const { subs: list, onChange: ch, onLock: lk } = me.current;
    lk?.(false); setHeld(null); dy.setValue(0);
    const a = list.findIndex((y) => y.id === id), b = Math.max(0, Math.min(list.length - 1, a + Math.round(d / h)));
    if (a < 0 || a === b) return;
    const next = list.filter((y) => y.id !== id);
    next.splice(b, 0, list[a]);
    springNext(); ch(next);
  };
  const save = (id, t = text) => {
    if (live.current !== id) return; // submit then blur: save once
    live.current = null;
    const name = t.trim();
    setEdit(null);
    if (!name) springNext();
    onChange(name ? subs.map((y) => (y.id === id ? { ...y, name } : y)) : subs.filter((y) => y.id !== id));
  };
  const del = (id) => { springNext(); onChange(subs.filter((y) => y.id !== id)); };
  return subs.map((x) => {
    const on = held === x.id;
    const row = (
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: pad, height: h },
        line && { borderBottomWidth: 1, borderBottomColor: C.line }]}>
        <Pressable onPress={() => onChange(subs.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))} hitSlop={8}><Box done={x.done} tone={tone} size={size} /></Pressable>
        {edit === x.id
          ? <TextInput autoFocus value={text} onChangeText={setText} onSubmitEditing={(e) => save(x.id, e.nativeEvent.text)} onBlur={() => save(x.id)} returnKeyType="done"
              style={{ flex: 1, fontWeight: '500', fontSize: fs, color: C.ink, padding: 0, borderBottomWidth: 1.5, borderBottomColor: tone }} />
          : <Pressable onPress={() => { live.current = x.id; setEdit(x.id); setText(x.name); }} style={{ flex: 1, height: h, justifyContent: 'center' }}>
              <T s={fs} c={x.done ? C.muted : C.ink} numberOfLines={1} style={x.done && { textDecorationLine: 'line-through' }}>{x.name}</T>
            </Pressable>}
        {cross && <Pressable onPress={() => del(x.id)} hitSlop={8}><T s={18} c={C.muted}>×</T></Pressable>}
        <View {...pan(x.id).panHandlers} hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }} style={{ paddingHorizontal: 6, height: h, justifyContent: 'center' }}><T s={16} c={C.muted}>≡</T></View>
      </View>
    );
    return (
      <Animated.View key={x.id} style={on && [st.held, { marginHorizontal: 0, paddingHorizontal: 0, backgroundColor: LOOK.dark ? '#1A1A20' : '#FFFFFF', transform: [{ translateY: dy }, { scale: 1.02 }] }]}>
        {cross ? row : <SwipeRow onDelete={() => onChange(subs.filter((y) => y.id !== x.id))} style={{ marginRight: -10 }}>{row}</SwipeRow>}
      </Animated.View>
    );
  });
}

const ANY_DAY = { open: true }; // ponytail: remembered for this app run only; persist if it matters
function Day({ n, goals, loose, checks, toggle, onItem, onSubs, onFocus, onDrop, onMove, onLock, scroller, onGoal }) {
  const [open, setOpen] = useState(null); // row key that is opened
  const [adding, setAdding] = useState(null); // row key taking a new subtask
  const [draft, setDraft] = useState('');
  const [anyOpen, setAnyOpen] = useState(ANY_DAY.open);
  const [shut, setShut] = useState({}); // goal group name -> open?
  const items = itemsOn(goals, loose, n).sort((a, b) => a.min - b.min);
  const can = n <= NOW;
  const clock = new Date().getHours() * 60 + new Date().getMinutes();
  const ahead = n === NOW ? items.filter((i) => i.min < 1440 && i.min + 30 > clock && !isDone(checks, i.key)) : []; // timed, not done, started under 30 min ago
  const now = ahead[0] || null, next = ahead[1] || null;
  const pace = n === NOW ? [...goals.flatMap((g) => g.steps.filter((s) => s.on && ownPace(s)).map((s) => ({ s, g }))), ...loose.filter(ownPace).map((s) => ({ s, g: null }))] : [];
  const flip = (k) => { springNext('opacity'); setOpen(open === k ? null : k); setAdding(null); }; // same spring as everything else; parts fade in rather than pop
  const addSub = (t = draft) => {
    const name = t.trim();
    const i = items.find((x) => x.key === adding);
    if (!name || !i) return setAdding(null);
    springNext();
    onSubs(i, [...(i.s.subs || []), { id: `sub-${Date.now()}`, name, done: false }]);
    setDraft(''); // stays open for the next one; an empty Done closes it
  };
  const fr = LOOK.frost;
  const doneN = items.filter((i) => isDone(checks, i.key)).length;
  // Time drag (Dec 16): hold a row to lift it, drag for 15-minute steps (14 px each). The time picks the slot;
  // the rows in between slide aside live, and on release the row springs into that slot.
  // Near the top or bottom of the screen the list scrolls on its own (faster the closer to the edge) and the row stays under the finger.
  const lay = useRef({}).current; // row key -> its { y, height } in the list
  const shifts = useRef({}).current; // row key -> how far it slides aside
  const sh = (k) => shifts[k] || (shifts[k] = new Animated.Value(0));
  const dy = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const [drag, setDrag] = useState(null);
  const dragR = useRef(null), grabbed = useRef(false), fns = useRef(null);
  const start = (i, a) => {
    const L = lay[i.key];
    if (!L) return;
    const min = Math.min(i.min, 1425);
    dragR.current = { key: i.key, i, a, t: a, min0: min, min, pitch: L.height + (open === i.key ? 8 : 0) };
    edge.y0 = scroller.sc.y;
    onLock(true);
    setDrag({ ...dragR.current });
    Animated.spring(lift, { toValue: 1, stiffness: 300, damping: 16, mass: 1, useNativeDriver: true }).start();
  };
  fns.current = {
    move: (d) => {
      const D = dragR.current;
      if (!D) return;
      dy.setValue(d);
      // The time follows the rows: between two rows it runs from one's time to the next's, so a big gap passes as fast as a small one.
      // Past the first or last row: 15 minutes per 14 pt.
      const me = lay[D.key];
      const c = me ? me.y + me.height / 2 + d : 0;
      const pts = items.filter((x) => lay[x.key]).map((x) => [lay[x.key].y + lay[x.key].height / 2, x.key === D.key ? D.min0 : Math.min(x.min, 1425)]);
      const k = pts.findIndex(([y]) => y > c), last = pts[pts.length - 1];
      const raw = !me ? D.min0 + (d / 14) * 15 : k === 0 ? pts[0][1] - ((pts[0][0] - c) / 14) * 15 : k < 0 ? last[1] + ((c - last[0]) / 14) * 15
        : pts[k - 1][1] + ((c - pts[k - 1][0]) / (pts[k][0] - pts[k - 1][0])) * (pts[k][1] - pts[k - 1][1]);
      const min = Math.max(300, Math.min(1425, Math.round(raw / 15) * 15));
      if (min === D.min) return;
      D.min = min;
      const t = items.filter((x) => x.key !== D.key && x.min <= min).length;
      if (t !== D.t) {
        D.t = t;
        items.forEach((x, j) => x.key !== D.key && Animated.spring(sh(x.key), { toValue: D.a < t && j > D.a && j <= t ? -D.pitch : t < D.a && j >= t && j < D.a ? D.pitch : 0, stiffness: 260, damping: 22, mass: 1, useNativeDriver: true }).start());
      }
      setDrag({ ...D });
    },
    drop: () => {
      const D = dragR.current;
      if (!D) return;
      dragR.current = null;
      grabbed.current = false;
      cancelAnimationFrame(edge.raf);
      edge.raf = 0;
      edge.g = null;
      const me = lay[D.key], to = items[D.t] && lay[items[D.t].key];
      const land = D.t === D.a || !me || !to ? 0 : D.t > D.a ? to.y + to.height - (me.y + me.height) : to.y - me.y;
      Animated.parallel([
        Animated.spring(dy, { toValue: land, stiffness: 260, damping: 18, mass: 1, useNativeDriver: true }),
        Animated.spring(lift, { toValue: 0, stiffness: 260, damping: 18, mass: 1, useNativeDriver: true }),
      ]).start(() => {
        if (D.min !== D.min0) onMove(D.i, n, D.min); // re-sorts the list; the offsets reset in the layout effect below
        setDrag(null);
        onLock(false);
      });
    },
  };
  useLayoutEffect(() => {
    if (drag) return;
    dy.setValue(0);
    Object.values(shifts).forEach((v) => v.setValue(0));
  }, [drag]);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: () => !!dragR.current,
    onPanResponderGrant: () => { grabbed.current = true; },
    onPanResponderMove: (_, g) => { edge.g = g; fns.current.move(g.dy + scroller.sc.y - edge.y0); if (!edge.raf) roll(); },
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: () => fns.current.drop(),
    onPanResponderTerminate: () => fns.current.drop(),
  })).current;
  const edge = useRef({ g: null, raf: 0, y0: 0 }).current;
  const roll = () => {
    edge.raf = 0;
    const g = edge.g, sc = scroller.sc;
    if (!dragR.current || !g) return;
    const top = 130, bot = sc.h - DOCK_H - 100;
    const v = g.moveY < top ? (g.moveY - top) / 5 : g.moveY > bot ? (g.moveY - bot) / 5 : 0;
    const y = Math.max(0, Math.min(sc.ch - sc.h, sc.y + Math.max(-16, Math.min(16, v))));
    if (!v || y === sc.y) return;
    sc.y = y;
    scroller.sv.current?.scrollTo({ y, animated: false });
    fns.current.move(g.dy + y - edge.y0);
    edge.raf = requestAnimationFrame(roll);
  };
  // held but let go without moving: the list never took the touch, so drop here (next frame, after a take-over would have happened)
  const letGo = () => requestAnimationFrame(() => { if (dragR.current && !grabbed.current) fns.current.drop(); });
  // My Day (Dec 18): timed rows first as a timeline; "any time" rows fold into one dropdown, grouped by goal.
  const timed = items.filter((i) => i.min < 1440), loosed = items.filter((i) => i.min >= 1440);
  const groups = [...new Map(loosed.map((i) => [i.g?.name || 'Not in a goal', []])).entries()]
    .map(([name]) => { const xs = loosed.filter((i) => (i.g?.name || 'Not in a goal') === name); return [name, xs, toneOf(xs[0].g, xs[0].s)[1]]; })
    .sort((x, y) => (x[0] === 'Not in a goal') - (y[0] === 'Not in a goal'));
  const row = (i, j, grp = false) => { // grp: inside an any-time goal group, so the time and goal line are implied
          const done = isDone(checks, i.key);
          const tone = toneOf(i.g, i.s);
          const isOpen = open === i.key;
          const subs = i.s.subs || [];
          const held = drag?.key === i.key;
          return (
            <Animated.View key={i.key} onLayout={(e) => { lay[i.key] = e.nativeEvent.layout; }}
              style={[isOpen && st.openRow, held && [st.held, { backgroundColor: LOOK.dark ? '#1A1A20' : '#FFFFFF' }], { transform: [{ translateY: held ? dy : sh(i.key) }, { scale: held ? lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) : 1 }] }]}>
              <SwipeRow onDelete={() => onDrop(i.s, i.g, i.s.type === 'habit' && !i.s.only ? n : null)} label={i.s.type === 'habit' && !i.s.only ? 'Skip\nthis day' : undefined}>
              <Sweep on={done} color={tone[1]}>
              <View style={st.row}>
                {held ? <View style={st.timeBub}><T s={12} f="b" c="#FFFFFF">{hm(drag.min)}</T></View> : <T s={12} c={C.muted} style={{ width: 40 }}>{grp ? '' : i.t}</T>}
                <Pressable onPress={() => toggle(i.key, i)} disabled={!can} hitSlop={10}>
                  <Box done={done} tone={tone[1]} round={i.s.type === 'habit'} />
                </Pressable>
                <Pressable onPress={() => flip(i.key)} onLongPress={() => start(i, j)} delayLongPress={300} onPressOut={letGo} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Strike on={done} color={tone[1]}><T s={14} f={i === now ? 'b' : 'r'} c={done ? C.muted : C.ink} numberOfLines={1}>{i.s.name}</T></Strike>
                    {isOpen && i.g ? (
                      <Pressable onPress={() => onGoal(i.g, i.s.id)} hitSlop={6} style={{ alignSelf: 'flex-start' }}><T s={11} f="b" c={tone[1]} numberOfLines={1}>↳ {i.g.name} ›</T></Pressable>
                    ) : ((!grp && !!i.g) || subs.length > 0) && <T s={11} c={tone[1]} numberOfLines={1}>{[!grp && i.g && `↳ ${i.g.name}`, subs.length && `${subs.filter((x) => x.done).length} of ${subs.length}`].filter(Boolean).join(' · ')}</T>}
                  </View>
                  <T s={16} c={C.muted}>{isOpen ? '⌃' : '›'}</T>
                </Pressable>
              </View>
              </Sweep>
              </SwipeRow>
              {isOpen && (
                <>
                  <SubList subs={subs} tone={tone[1]} onChange={(v) => onSubs(i, v)} onLock={onLock} />
                  {adding === i.key && (
                    <View style={st.subRow}>
                      <Box done={false} tone={C.line} size={14} />
                      <TextInput autoFocus value={draft} onChangeText={setDraft} onSubmitEditing={(e) => addSub(e.nativeEvent.text)} blurOnSubmit={false} returnKeyType="done" placeholder="Name the subtask"
                        placeholderTextColor={C.muted} style={{ flex: 1, fontWeight: '500', fontSize: 13, color: C.ink, padding: 0 }} />
                      <Pressable onPress={() => addSub()} hitSlop={8} style={[st.miniBtn, draft.trim() && { backgroundColor: C.accent, borderColor: C.accent }]}>
                        <T s={13} f="b" c={draft.trim() ? C.on : C.accent}>{draft.trim() ? 'Add' : 'Done'}</T>
                      </Pressable>
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 52, paddingTop: 8 }}>
                    <Pressable onPress={() => onItem({ s: i.s, g: i.g, n })} style={[st.miniBtn, { backgroundColor: C.accent, borderColor: C.accent }]}><T s={13} f="b" c={C.on}>Edit details</T></Pressable>
                    {i.s.type === 'todo' && adding !== i.key && (
                      <Pressable onPress={() => { setAdding(i.key); setDraft(''); }} style={st.miniBtn}><T s={13} f="b" c={C.accent}>+ Subtask</T></Pressable>
                    )}
                  </View>
                </>
              )}
            </Animated.View>
          );
  };
  return (
    <Stagger>
      <DayBar done={doneN} total={items.length} />
      {n === NOW && !items.length ? null : n === NOW ? (
        <View style={[st.now, LOOK.dark && { backgroundColor: 'rgba(10,10,14,0.55)', borderWidth: 1.5, borderColor: C.edge }, fr && { marginTop: 12, backgroundColor: 'rgba(255,255,255,0.93)', borderWidth: 1, borderColor: C.edge }]}>
          <View style={{ flex: 1, gap: 4 }}>
            <T s={11} f={fr ? 'b' : 'm'} c={fr ? C.accent : LOOK.dark ? 'rgba(255,255,255,0.7)' : '#C9D2DE'} style={{ letterSpacing: 1 }}>{FRESH.on ? `NEXT${now ? ` · ${now.s.when === 'time' ? now.s.at : now.s.when}` : ''}` : 'NOW · 3:00 – 4:30'}</T>
            <T s={18} f={fr ? 'b' : 'm'} c={fr ? C.ink : LOOK.dark ? '#FFFFFF' : C.white}>{now ? now.s.name : 'Nothing else with a time today'}</T>
            {(next || !FRESH.on) && <T s={12} c={fr ? C.muted : LOOK.dark ? 'rgba(255,255,255,0.7)' : '#C9D2DE'}>{FRESH.on ? '' : '42 min left · '}{next ? `Then: ${next.s.name}, ${next.s.when === 'time' ? next.s.at : next.s.when.toLowerCase()}` : ''}</T>}
          </View>
          {!!now && <Pressable onPress={() => onFocus(now)} style={[st.focusBtn, LOOK.dark && { backgroundColor: '#FFFFFF' }, fr && { backgroundColor: C.accent }]}><T s={13} f="b" c={fr ? '#FFFFFF' : LOOK.dark ? '#16161A' : C.accent}>Focus</T></Pressable>}
        </View>
      ) : (
        <View style={[st.found, { marginHorizontal: 0, marginTop: 16, backgroundColor: n < NOW ? C.white : C.tint }]}>
          <T s={13} c={n < NOW ? C.ink : L('#33465F')} style={{ flex: 1 }}>{n < NOW ? 'Looking back. Tap anything you missed to check it off.' : 'Planned. You can check these off on the day.'}</T>
        </View>
      )}

      {!items.length ? <Empty kind="day" still={n < NOW} style={{ marginTop: 12 }} title={n < NOW ? 'Nothing was planned this day.' : n === NOW ? 'Plan your first day' : 'Plan this day'}
        line={n < NOW ? null : n === NOW ? 'One to-do is enough to start.' : 'Add something for later.'}
        action={n < NOW ? null : '+ Add a to-do'} onPress={() => { const x = newLoose('todo'); onItem({ ...x, s: { ...x.s, date: n, days: D7(wd(n)) }, n }); }} /> :
      <View {...pan.panHandlers} style={[{ marginTop: 12 }, fr && { backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: C.edge, paddingHorizontal: 14, paddingVertical: 4 }]}>
        {timed.map((i) => row(i, items.indexOf(i)))}
        {loosed.length > 0 && (
          <>
            <Pressable onPress={() => { springNext('opacity'); ANY_DAY.open = !anyOpen; setAnyOpen(!anyOpen); }} style={[st.row, { justifyContent: 'space-between' }, timed.length > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.edge }]}>
              <T s={14} f="b" c={C.ink}>Any time today · {loosed.length}</T>
              <T s={12} f="b" c={C.accent}>{loosed.filter((i) => isDone(checks, i.key)).length} done {anyOpen ? '▴' : '▾'}</T>
            </Pressable>
            {anyOpen && groups.map(([name, xs, tone]) => {
              const gOpen = shut[name] ?? loosed.length <= 8; // busy day: groups start closed
              return (
                <View key={name}>
                  {groups.length > 1 && (
                    <Pressable onPress={() => { springNext('opacity'); setShut({ ...shut, [name]: !gOpen }); }} style={[st.row, { minHeight: 40, paddingLeft: 52, justifyContent: 'space-between' }]}>
                      <T s={13} f="b" c={tone}>{name}</T>
                      <T s={12} c={C.muted}>{xs.filter((i) => isDone(checks, i.key)).length} of {xs.length} {gOpen ? '▴' : '▾'}</T>
                    </Pressable>
                  )}
                  {gOpen && xs.map((i) => row(i, items.indexOf(i), groups.length > 1))}
                </View>
              );
            })}
          </>
        )}
      </View>}

      {pace.length > 0 && (
        <View style={[st.card, { marginHorizontal: 0, gap: 4 }]}>
          <T s={12} f="k" c={C.muted}>Own pace</T>
          {pace.map(({ s, g }) => {
            const k = `pace|${s.id}`;
            const done = isDone(checks, k);
            return (
              <SwipeRow key={s.id} onDelete={() => onDrop(s, g, null)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, backgroundColor: C.white }}>
                <Pressable onPress={() => toggle(k)} hitSlop={10}>
                  <View style={[st.dot, { borderRadius: 3, borderColor: toneOf(g, s)[1] }, done && { backgroundColor: toneOf(g, s)[1] }]} />
                </Pressable>
                <Pressable onPress={() => onItem({ s, g, n: null })} style={{ flex: 1 }}>
                  <T s={14} c={done ? C.muted : C.ink} numberOfLines={1}>{s.name}</T>
                  {!!g && <T s={11} c={toneOf(g, s)[1]} numberOfLines={1}>↳ {g.name}</T>}
                </Pressable>
              </View>
              </SwipeRow>
            );
          })}
        </View>
      )}

    </Stagger>
  );
}

/* ---------- Week ---------- */
function Week({ n, goals, loose, checks, pick }) {
  const mon = n - wd(n);
  const days = Array.from({ length: 7 }, (_, i) => mon + i);
  const per = days.map((d) => itemsOn(goals, loose, d));
  const all = per.flat();
  const doneN = all.filter((i) => isDone(checks, i.key)).length;
  return (
    <Stagger>
      <View style={[st.card, { flexDirection: 'row', paddingTop: 16, paddingHorizontal: 12 }]}>
        {days.map((d, k) => {
          const today = d === NOW;
          return (
            <Pressable key={d} onPress={() => pick(d)} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
              <View style={{ height: 100, justifyContent: 'flex-end', gap: 2 }}>
                {per[k].slice(0, 12).reverse().map((i) => {
                  const tone = toneOf(i.g, i.s);
                  return <View key={i.key} style={{ width: 26, height: 6, borderRadius: 2, backgroundColor: isDone(checks, i.key) ? tone[1] : tone[0] }} />;
                })}
              </View>
              <View style={[st.dayPill, today && { backgroundColor: C.accent }]}>
                <T s={11} c={today ? C.white : C.ink}>{DN[k]}</T>
                <T s={15} f="b" c={today ? C.white : C.ink}>{dt(d).getDate()}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Over s={12} style={{ marginHorizontal: 24, marginTop: 8 }}>Solid blocks are done. Tap a day to open it.</Over>
        {days.map((d, k) => {
          if (!per[k].length) return null;
          const xs = per[k].filter((i) => !daily(i.s));
          const dl = per[k].filter((i) => daily(i.s));
          const dd = dl.filter((i) => isDone(checks, i.key)).length;
          return (
            <Pressable key={d} onPress={() => pick(d)} style={[st.card, { marginTop: 10, gap: 8 }, d === NOW && { borderWidth: 1.5, borderColor: C.accent }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T s={14} f="b">{DN[k]} {dt(d).getDate()}{d === NOW ? ' · Today' : ''}</T>
                {dl.length > 0 && <T s={12} c={C.muted}>{dl.length} daily habits</T>}
              </View>
              {xs.map((i) => {
                const tone = toneOf(i.g, i.s);
                const done = isDone(checks, i.key);
                return (
                  <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <T s={12} c={C.muted} style={{ width: 40 }}>{i.t}</T>
                    <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: tone[1] }} />
                    <T s={14} c={done ? C.muted : C.ink} style={{ flex: 1 }} numberOfLines={1}>{i.s.name}</T>
                    {done && <T s={12} f="b" c={tone[1]}>✓</T>}
                  </View>
                );
              })}
            </Pressable>
          );
        })}
    </Stagger>
  );
}

/* ---------- Month ---------- */
function Month({ n, goals, loose, checks, pick }) {
  const d0 = dt(n);
  const n1 = n - d0.getDate() + 1;
  const len = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  const start = n1 - wd(n1);
  const rows = Array.from({ length: Math.ceil((n1 + len - start) / 7) }, (_, r) => Array.from({ length: 7 }, (_, i) => start + r * 7 + i));
  const inM = (d) => d >= n1 && d < n1 + len;
  const [peek, setPeek] = useState(null); // a day opened in place, view only; tap it again to close, Open day to go there
  const tap = (d) => { if (!inM(d)) return pick(d); foldNext(); setPeek(peek === d ? null : d); }; // size springs, no fade: a fade cut short by a quick re-tap could stick
  const marks = goals.flatMap((g) => {
    const due = g.kind === 'Keep up' ? !g.span && g.until : g.by;
    return due ? [{ d: num(due), name: `${g.kind === 'Keep up' ? 'Ends' : 'Due'}: ${g.name}`, tone: toneOf(g) }] : [];
  });
  const spans = [...goals.filter((g) => g.span).map((g) => [g.span[0], g.span[1], g.name, toneOf(g)])];
  const cell = (d) => [
    ...itemsOn(goals, loose, d).filter((i) => !daily(i.s)).map((i) => ({ key: i.key, name: i.s.name, tone: toneOf(i.g, i.s), done: isDone(checks, i.key) })),
    ...marks.filter((m) => m.d === d).map((m) => ({ key: m.name, name: m.name, tone: m.tone, bold: true })),
  ];
  return (
    <Stagger>
      <View style={[st.card, { marginHorizontal: 12, paddingHorizontal: 4, paddingTop: 12, paddingBottom: 6, overflow: 'hidden' }]}>
        <View style={{ flexDirection: 'row', paddingBottom: 4 }}>
          {DN.map((d, i) => {
            const on = i === wd(NOW) && inM(NOW);
            return <T key={d} s={10} f="k" c={on ? C.ink : C.muted} style={{ flex: 1, textAlign: 'center', letterSpacing: 0.8 }}>{d}</T>;
          })}
        </View>
        {rows.map((row, ri) => (
          <View key={ri} style={{ marginTop: 6 }}>
            <View style={{ flexDirection: 'row' }}>
              {row.map((d, i) => {
                const today = d === NOW;
                return (
                  <Pressable key={i} onPress={() => tap(d)} hitSlop={{ top: 8, bottom: 8 }} style={{ flex: 1, alignItems: 'center' }}>
                    <View style={[{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, today && { backgroundColor: C.accent }, peek === d && !today && { borderWidth: 1.5, borderColor: C.ink }]}>
                      <T s={12} f="b" c={today ? C.white : inM(d) ? C.ink : L('#B5AFA3')} style={!inM(d) && { opacity: 0.5 }}>{dt(d).getDate()}</T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {spans.map(([a, b, name, [fill, bar]]) => {
              const s0 = row.findIndex((d) => d >= a && d <= b);
              if (s0 < 0) return null;
              const s1 = row.length - 1 - [...row].reverse().findIndex((d) => d >= a && d <= b);
              return (
                <View key={name} style={{ flexDirection: 'row', marginTop: 2 }}>
                  <View style={{ flex: s0 }} />
                  <View style={{ flex: s1 - s0 + 1, marginHorizontal: 2, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: fill }}>
                    <T s={10} f="b" c={bar} numberOfLines={1} ellipsizeMode="clip">{name}</T>
                  </View>
                  <View style={{ flex: 6 - s1 }} />
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', minHeight: 70 }}>
              {row.map((d, i) => {
                const items = inM(d) ? cell(d) : [];
                const past = d < NOW;
                return (
                  <Pressable key={i} onPress={() => tap(d)} style={{ flex: 1, marginHorizontal: 1, paddingTop: 4, paddingBottom: 6, gap: 3, borderRadius: 10, backgroundColor: peek === d ? C.tint : undefined }}>
                    {items.slice(0, 3).map((x) => (
                      <View key={x.key} style={{ marginHorizontal: 1, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 6, backgroundColor: x.tone[0], opacity: past && !x.done ? 0.5 : 1 }}>
                        <T s={10} f={x.bold ? 'b' : 'm'} c={x.done ? C.muted : C.ink} numberOfLines={1} ellipsizeMode="clip" style={x.done && { textDecorationLine: 'line-through' }}>{x.name}</T>
                      </View>
                    ))}
                    {items.length > 3 && <T s={10} f="b" c={C.muted} style={{ paddingLeft: 4 }}>+{items.length - 3}</T>}
                  </Pressable>
                );
              })}
            </View>
            {row.includes(peek) && (() => {
              const due = marks.filter((m) => m.d === peek);
              const xs = itemsOn(goals, loose, peek);
              return (
                <Drop key={peek} style={{ margin: 4, marginTop: 6, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.tint, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                    <T s={16} f="b" style={{ flex: 1 }}>{peek === NOW ? 'Today' : longDate(dt(peek))}</T>
                    <T s={12} c={C.muted}>{xs.length} step{xs.length === 1 ? '' : 's'}</T>
                    <Pressable onPress={() => { foldNext(); setPeek(null); }} hitSlop={12} style={{ marginLeft: 12 }}><T s={18} c={C.muted}>×</T></Pressable>
                  </View>
                  {due.map((m) => <T key={m.name} s={12} f="b" c={m.tone[1]} style={{ marginBottom: 4 }}>{m.name}</T>)}
                  {xs.length === 0 && <T s={13} c={C.muted}>Nothing planned.</T>}
                  {xs.map((x) => {
                    const tone = toneOf(x.g, x.s);
                    const done = isDone(checks, x.key);
                    return (
                      <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 }}>
                        <T s={12} c={C.muted} style={{ width: 40 }}>{x.t}</T>
                        <View style={{ width: 10, height: 10, borderRadius: x.s.type === 'habit' ? 5 : 2, borderWidth: 1.5, borderColor: tone[1], backgroundColor: done ? tone[1] : 'transparent' }} />
                        <T s={14} c={done ? C.muted : C.ink} numberOfLines={1} style={[{ flex: 1 }, done && { textDecorationLine: 'line-through' }]}>{x.s.name}</T>
                      </View>
                    );
                  })}
                  <Pressable onPress={() => pick(peek)} style={[st.pillBtn, { marginTop: 10, alignItems: 'center' }]}>
                    <T s={14} f="b" c={C.on}>Open {peek === NOW ? 'today' : shortDate(dt(peek))}</T>
                  </Pressable>
                </Drop>
              );
            })()}
          </View>
        ))}
      </View>
      <View style={{ marginHorizontal: 24, marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 }}>
        {[...goals.map((g) => [g.name, toneOf(g)]), ['Not part of a goal', SAND]].map(([name, tone]) => (
          <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: tone[1] }} />
            <Over s={12}>{name}</Over>
          </View>
        ))}
      </View>
      <Over s={12} style={{ marginHorizontal: 24, marginTop: 8 }}>Daily habits stay on My Day so the month stays readable. Tap a day to see its steps, tap it again to close them.</Over>
    </Stagger>
  );
}

/* ---------- Goals tab: each goal holds its habits + to-dos. Edit here, every view follows. ---------- */
// Legend swatch: a solid bar for habits, three pieces for to-dos (matches the rings).
const Key = ({ tone, pieces }) => (
  <View style={{ flexDirection: 'row', gap: 2, width: 18 }}>
    {(pieces ? [0, 1, 2] : [0]).map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: pieces ? 0 : 2, backgroundColor: tone[1] }} />)}
  </View>
);
function GoalPanel({ g, checks, toggle, onEdit, onEditStep, onLog, onDelete, open = true, onToggle = null }) {
  const tone = toneOf(g);
  const p = goalTally(g, checks);
  const ng = g.kind === 'Number' ? numberize(g) : null;
  const steps = g.steps.filter((s) => s.on && !s.only).sort((a, b) => (a.type === b.type ? (a.date ?? 99) - (b.date ?? 99) : a.type === 'habit' ? -1 : 1));
  // Plans fold-down (Dec 18): closed = one line (ring, name, counts); tap to open the whole card.
  const nH = steps.filter((s) => s.type === 'habit').length, nT = steps.length - nH;
  const both = [p.h[0] + p.t[0], p.h[1] + p.t[1]]; // one plain percent: habit check-ins this month plus to-dos done
  if (!open) return (
    <Pressable onPress={onToggle} style={[st.card, { marginTop: 0, marginHorizontal: 0, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
      <Ring h={ng ? [ng.pct, 1] : both} tone={tone} size={40} pct />
      <View style={{ flex: 1, gap: 2 }}>
        <T s={15} f="b" numberOfLines={1}>{g.name}</T>
        <T s={12} c={C.muted} numberOfLines={1}>{[ng ? ng.note : null, nH && `${nH} habit${nH > 1 ? 's' : ''}`, nT && `${p.t[0]} of ${nT} to-do${nT > 1 ? 's' : ''}`, metaOf(g)].filter(Boolean).join(' · ')}</T>
      </View>
      <T s={14} c={C.muted}>▾</T>
    </Pressable>
  );
  // Open card: a tap anywhere but a check box, Log or Edit closes it. Editing is only through the Edit button.
  return (
    <Pressable disabled={!onToggle} onPress={onToggle} style={[st.card, { marginTop: 0, marginHorizontal: 0, padding: 16, gap: 10 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Kind k={g.kind} />
        <T s={12} c={C.muted}>{metaOf(g)}{onToggle ? '  ▴' : ''}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ring h={ng ? [ng.pct, 1] : both} tone={tone} size={60} pct />
        <View style={{ flex: 1, gap: 3 }}>
          <T s={15} f="b">{g.name}</T>
          {ng ? <T s={12} c={C.muted}>{ng.note}</T> : (
            <>
              {!!p.h[1] && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Tick v={p.h.join()}><T s={12} c={C.muted}>Habits: {p.h[0]} of {p.h[1]} this month</T></Tick></View>}
              {!!p.t[1] && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Tick v={p.t.join()}><T s={12} c={C.muted}>To-dos: {p.t[0]} of {p.t[1]} done</T></Tick></View>}
            </>
          )}
        </View>
      </View>
      {ng && <LogBox g={ng} onLog={onLog} />}
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }}>
        {steps.some((s) => s.type === 'habit') && (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 3, height: 18, alignItems: 'center' }}>
            {DAYS.map((d, i) => <T key={i} s={10} f={WK + i === NOW ? 'b' : 'r'} c={WK + i === NOW ? C.accent : C.muted} style={{ width: 13, textAlign: 'center' }}>{d}</T>)}
          </View>
        )}
        {steps.map((s) => {
          if (s.type === 'habit') return (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
              {/* today's check, same as My Day; a new day starts empty */}
              <Pressable disabled={!occurs(s, NOW)} onPress={() => toggle(`${NOW}|${s.id}`)} hitSlop={10}>
                <Box done={isDone(checks, `${NOW}|${s.id}`)} tone={occurs(s, NOW) ? tone[1] : C.line} round size={14} />
              </Pressable>
              <View style={{ flex: 1 }}><T s={14} numberOfLines={1}>{s.name}</T><T s={11} c={C.muted} numberOfLines={1}>{summary(s)}</T></View>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {WEEKN().map((d) => {
                  const on = occurs(s, d);
                  const k = `${d}|${s.id}`;
                  const v = on && isDone(checks, k);
                  return (
                    <Pressable key={d} disabled={!on || d > NOW} onPress={() => toggle(k)} hitSlop={3} style={{
                      width: 13, height: 13, borderRadius: 3.5, backgroundColor: !on ? 'transparent' : v ? tone[1] : d < NOW ? tone[0] : C.empty,
                      borderWidth: !on ? 1 : d === NOW && !v ? 1.5 : 0, borderColor: !on ? C.line : tone[1] }} />
                  );
                })}
              </View>
            </View>
          );
          const k = `${s.date ?? 'pace'}|${s.id}`;
          const done = isDone(checks, k);
          return (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 34 }}>
              <Pressable disabled={!!s.date && s.date > NOW} onPress={() => toggle(k)} hitSlop={10}>
                <View style={[st.dot, { borderRadius: 3, borderColor: tone[1] }, done && { backgroundColor: tone[1] }]} />
              </Pressable>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T s={14} c={done ? C.muted : C.ink} style={{ flex: 1 }} numberOfLines={1}>{s.name}</T>
                {!!s.subs?.length && !done && <T s={11} c={tone[1]}>{s.subs.filter((x) => x.done).length}/{s.subs.length}</T>}
                <T s={11} c={!done && s.date < NOW ? MISS : C.muted}>{done ? 'done' : !s.date ? 'own pace' : s.date === NOW ? 'today' : s.date < NOW ? 'missed' : shortDate(dt(s.date))}</T>
              </View>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={onEdit} hitSlop={8} style={[st.logBtn, { paddingHorizontal: 16 }]}><T s={13} f="b" c={C.accent}>{isProject(g) ? 'Edit project' : 'Edit goal'}</T></Pressable>
        <T s={11} c={C.muted}>Swipe left to delete</T>
      </View>
    </Pressable>
  );
}

const isProject = (g) => g.kind === 'Finish';
const newLoose = (type) => ({ s: type === 'habit' ? { ...hb(`own-${Date.now()}`, '', D7(0, 1, 2, 3, 4), '9:00 am'), when: 'Anytime' }
  : { ...mk(`own-${Date.now()}`, '', 'todo', D7(wd(NOW))), date: NOW }, g: null, n: NOW, isNew: true });

function HabitCard({ s, checks, toggle, onEdit }) {
  const tone = toneOf(null, s);
  const [kept, all] = tally(SINCE().filter((d) => occurs(s, d)).map((d) => `${d}|${s.id}`), checks);
  return (
    <View style={[st.card, { marginTop: 0, marginHorizontal: 0, gap: 10 }]}>
      <Pressable onPress={onEdit} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tone[1] }} />
        <View style={{ flex: 1 }}><T s={15} f="b">{s.name}</T><T s={12} c={C.muted}>{summary(s)}</T></View>
        <T s={18} c={C.muted}>›</T>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {WEEKN().map((d, i) => {
          const on = occurs(s, d);
          const k = `${d}|${s.id}`;
          const done = on && isDone(checks, k);
          return (
            <Pressable key={d} disabled={!on || d > NOW} onPress={() => toggle(k)} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <T s={11} f={d === NOW ? 'b' : 'r'} c={d === NOW ? C.ink : C.muted}>{DAYS[i]}</T>
              <View style={{ alignSelf: 'stretch', height: 22, borderRadius: 6, backgroundColor: done ? tone[1] : on ? tone[0] : 'transparent', borderWidth: on ? 0 : 1, borderColor: C.line }} />
            </Pressable>
          );
        })}
      </View>
      <T s={12} c={C.muted}>{all ? `${kept} of ${all} kept so far · ` : ''}{s.until ? `Ends ${shortDate(dt(s.until))}, ${s.until - NOW} days left` : 'No end date yet'}</T>
    </View>
  );
}

function GoalsTab({ goals, loose, checks, toggle, onNew, onEdit, onLog, onDelete, onItem, onDrop, onSubs }) {
  const [side, setSide] = useState(() => (goals.some((g) => g.kind === 'Finish') && !goals.some((g) => g.kind !== 'Finish') ? 'projects' : 'goals'));
  const [open, setOpen] = useState(null); // to-do id dropped down to show its subtasks
  const [openG, setOpenG] = useState(undefined); // goal card that is open; undefined = default (open if it's the only one)
  const proj = side === 'projects';
  const hab = side === 'habits', tds = side === 'todos';
  const dir = useDir(side, ['goals', 'projects', 'habits', 'todos']);
  const shown = hab || tds ? [] : goals.filter((g) => isProject(g) === proj);
  const curG = openG === undefined ? (shown.length === 1 ? shown[0].id : null) : openG;
  const tkey = (x) => `${x.date ?? 'pace'}|${x.id}`;
  const all = loose.filter((x) => x.type === 'todo' && x.on);
  const todos = all.filter((x) => !isDone(checks, tkey(x))).sort((a, b) => (a.date ?? 99) - (b.date ?? 99));
  const done = all.filter((x) => isDone(checks, tkey(x))).sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
  const todoRow = (x, isDoneRow) => {
    const subs = x.subs || [], has = subs.length > 0, isOpen = has && open === x.id, late = !isDoneRow && x.date && x.date < NOW;
    const tone = toneOf(null, x)[1];
    return (
      <View key={x.id}>
        <SwipeRow onDelete={() => onDrop(x, null, null)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, backgroundColor: '#FFFFFF' }}>
            <Pressable onPress={() => toggle(tkey(x))} hitSlop={8}><Box done={isDoneRow} tone={tone} /></Pressable>
            <Pressable onPress={() => (has ? (springNext('opacity'), setOpen(isOpen ? null : x.id)) : onItem({ s: x, g: null, n: x.date ?? null }))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 }}>
              <View style={{ flex: 1 }}>
                <T s={15} style={{ textDecorationLine: isDoneRow ? 'line-through' : 'none' }} c={isDoneRow ? C.muted : late ? MISS : C.ink} numberOfLines={1}>{x.name}</T>
                {has && <T s={11} c={C.muted}>{subs.filter((y) => y.done).length} of {subs.length} subtasks</T>}
              </View>
              <T s={12} c={late ? MISS : C.muted}>{x.date ? (x.date === NOW ? 'Today' : shortDate(dt(x.date))) : 'Any day'}</T>
              <T s={16} c={C.muted}>{isOpen ? '⌃' : '›'}</T>
            </Pressable>
          </View>
        </SwipeRow>
        {isOpen && (
          <View style={{ paddingBottom: 8 }}>
            <SubList subs={subs} tone={tone} onChange={(v) => onSubs({ s: x, g: null, key: tkey(x) }, v)} pad={34} />
            <View style={{ flexDirection: 'row', paddingLeft: 34, paddingTop: 6 }}>
              <Pressable onPress={() => onItem({ s: x, g: null, n: x.date ?? null })} style={st.miniBtn}><T s={13} f="b" c={C.accent}>Edit details</T></Pressable>
            </View>
          </View>
        )}
      </View>
    );
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: DOCK_SPACE }}>
      <Header kicker="Everything you add lives here" title="Plans" right={
        <Pressable onPress={() => (hab ? onItem(newLoose('habit')) : tds ? onItem(newLoose('todo')) : onNew(proj))} style={[st.pillBtn, { marginBottom: 4 }]}><T s={13} f="b" c={C.on}>{hab ? '+ New habit' : tds ? '+ New to-do' : proj ? '+ New project' : '+ New goal'}</T></Pressable>} />
      <Seg tone={creamTone('goals')} opts={[['goals', 'Goals'], ['projects', 'Projects'], ['habits', 'Habits'], ['todos', 'To-dos']]} val={side} set={setSide} />
      <Over s={13} style={{ marginHorizontal: 24, marginTop: 10 }}>{hab ? 'Habits on their own, each with an end date. Tap one to see how it has gone.' : tds ? 'One-off to-dos that are not part of a project. Done ones stay here.' : proj ? 'Things you finish: to-dos and a date.' : 'Who you are becoming: habits you keep and numbers you move.'}</Over>
      {tds ? (
        <Stagger key={side} dir={dir} style={{ paddingHorizontal: 24, paddingTop: 12, gap: 12 }}>
          <View style={[st.card, { marginTop: 0, marginHorizontal: 0, gap: 0, backgroundColor: '#FFFFFF' }]}>
            <T s={12} f="k" c={C.muted} style={{ marginBottom: 4 }}>Coming up</T>
            {todos.length ? todos.map((x) => todoRow(x, false)) : <T s={14} c={C.muted} style={{ paddingVertical: 10 }}>Nothing waiting. Nice.</T>}
            <Pressable onPress={() => onItem(newLoose('todo'))} style={{ minHeight: 44, justifyContent: 'center' }}><T s={14} f="b" c={C.accent}>+ New to-do</T></Pressable>
          </View>
          {done.length > 0 && (
            <View style={[st.card, { marginTop: 0, marginHorizontal: 0, gap: 0, backgroundColor: '#FFFFFF' }]}>
              <T s={12} f="k" c={C.muted} style={{ marginBottom: 4 }}>Done · {done.length}</T>
              {done.map((x) => todoRow(x, true))}
            </View>
          )}
          <Over s={12} style={{ textAlign: 'center' }}>Tap the box to check one off or bring it back. Swipe left to delete.</Over>
        </Stagger>
      ) : hab ? (
        <Stagger key={side} dir={dir} style={{ paddingHorizontal: 24, paddingTop: 12, gap: 12 }}>
          {!loose.some((x) => x.type === 'habit' && !x.only) && <Empty kind="plans" title="Add a habit of its own" line="One that isn't part of a goal." action="+ New habit" onPress={() => onItem(newLoose('habit'))} />}
          {loose.filter((x) => x.type === 'habit' && !x.only).map((x) => <SwipeRow key={x.id} onDelete={() => onDrop(x, null, null)} label={'Delete\nhabit'}><HabitCard s={x} checks={checks} toggle={toggle} onEdit={() => onItem({ s: x, g: null, n: null })} /></SwipeRow>)}
        </Stagger>
      ) : (
      <Stagger key={side} dir={dir} style={{ paddingHorizontal: 24, paddingTop: 12, gap: 12 }}>
        {!shown.length && <Empty kind="plans" title={proj ? 'Start your first project' : 'Set your first goal'} line={proj ? 'To-dos and a date to finish by.' : 'A habit you keep or a number you move.'} action={proj ? '+ New project' : '+ New goal'} onPress={() => onNew(proj)} />}
        {shown.map((g) => <SwipeRow key={g.id} onDelete={() => onDelete(g)} label={isProject(g) ? 'Delete\nproject' : 'Delete\ngoal'}><GoalPanel g={g} open={curG === g.id} onToggle={() => { foldNext(); setOpenG(curG === g.id ? null : g.id); }} checks={checks} toggle={toggle} onEdit={() => onEdit(g)} onEditStep={(id) => onEdit(g, id)} onLog={(x) => onLog(g, x)} /></SwipeRow>)}
        {shown.length > 0 && <Over s={12} style={{ textAlign: 'center' }}>Tap a {proj ? 'project' : 'goal'} to open or close it.{'\n'}{proj ? 'The ring is to-dos done.' : 'The ring is habits kept this month plus to-dos done.'}{'\n'}Tap a box to check it{proj ? '' : ' or fix a missed day'}. Edit with the Edit button.</Over>}
      </Stagger>
      )}
    </ScrollView>
  );
}

// The flow's answers -> a goal. Its steps keep their schedule; the views read them from there.
function placeGoal(def, steps, keep) {
  const { name, kind } = def;
  const all = steps.map((s) => ({ ...s, date: s.type !== 'todo' ? undefined : s.date ?? (s.days.some(Boolean) ? WK + s.days.indexOf(1) : undefined), from: s.from ?? (keep.has(s.id) ? undefined : NOW) }));
  const on = all.filter((s) => s.on);
  const habitDays = on.filter((s) => s.type === 'habit' && !anyDays(s) && !monthly(s)).reduce((a, s) => a + s.days.filter((v, i) => v && WK + i >= NOW).length, 0); // days left this week
  const todos = on.filter((s) => s.type === 'todo' && !free(s)).length;
  const own = on.filter(ownPace).length;
  const months = on.filter((s) => monthly(s) && s.dom).length;
  const sub = [habitDays && `${habitDays} habit day${habitDays > 1 ? 's' : ''}`, todos && `${todos} to-do${todos > 1 ? 's' : ''}`, months && `${months} monthly`,
    own && `${own} at your own pace`].filter(Boolean).join(' · ') || 'No steps yet';
  const p = def.prev || {};
  const goal = { ...p, name, kind, color: def.color, by: def.by, until: def.until, often: def.often, planNext: def.planNext, steps: all };
  if (kind === 'Number') Object.assign(goal, { start: +def.start || 0, target: +def.target || 1, unit: def.unit, log: p.log || [] });
  return { goal, toast: def.prev ? { title: `Saved ${name}`, sub: 'My Day, your week and your month now match' } : { title: `${name} is on your week`, sub } };
}

const Lbl = ({ children }) => <T s={12} f="m" c={C.muted} style={{ marginTop: 14, marginBottom: 6 }}>{children}</T>;
function Chips({ opts, val, set }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {opts.map(([k, label]) => (
        <Pick key={k} on={val === k} onPress={() => set(k)} style={[st.chipOpt, val === k && st.chipOn]}>
          <T s={13} f={val === k ? 'b' : 'r'} c={val === k ? C.white : C.ink}>{label}</T>
        </Pick>
      ))}
    </View>
  );
}
const TypeTag = ({ type, every, daily = false }) => (
  <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: type === 'habit' ? C.tint : C.seg }}>
    <T s={11} f="b" c={type === 'habit' ? C.accent : C.muted}>{type !== 'habit' ? 'To-do · once' : every === 'month' ? 'Habit · monthly' : daily ? 'Habit · daily' : every ? 'Habit · weekly' : 'Habit · repeats'}</T>
  </View>
);

// Is the keyboard up? The goal flow's bottom button turns into "Done" while it is, since number pads have no return key.
function useKeyboardUp() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardWillShow', () => setUp(true)), b = Keyboard.addListener('keyboardWillHide', () => setUp(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return up;
}
// Pickers scroll themselves into view inside the sheet that hosts them.
const ScrollCtx = createContext(null);
function useHostScroll() {
  const sv = useRef(null), y = useRef(0);
  const [ctx] = useState(() => ({ sv, y }));
  return { ctx, props: { ref: sv, scrollEventThrottle: 16, onScroll: (e) => { y.current = e.nativeEvent.contentOffset.y; } } };
}
function useIntoView() {
  const host = useContext(ScrollCtx), me = useRef(null);
  useEffect(() => {
    const t = setTimeout(() => me.current?.measureInWindow((_x, top, _w, h) => {
      const over = top + h - (Dimensions.get('window').height - 140); // 140: the sheet's bottom button
      if (host && over > 0) host.sv.current?.scrollTo({ y: host.y.current + over, animated: true });
    }), 80);
    return () => clearTimeout(t);
  }, []);
  return me;
}
const IntoView = ({ children }) => <View ref={useIntoView()}>{children}</View>;
// Month, day and year wheels; past days can't be picked. Nothing is set until you tap Confirm.
function DatePick({ value, min, onConfirm, onCancel }) {
  const [d, setD] = useState(value || min);
  const me = useIntoView();
  return (
    <View ref={me} style={{ marginTop: 10, paddingBottom: 10, borderRadius: 16, backgroundColor: C.white }}>
      <DateTimePicker mode="date" display="inline" minimumDate={min} value={d} themeVariant="light" accentColor={C.accent} onChange={(_e, x) => x && setD(x)} />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 8, paddingBottom: 4 }}>
        <Pressable onPress={onCancel} style={[st.bigBtn, { flex: 1, height: 46, backgroundColor: C.seg }]}><T s={15} f="b" c={C.ink}>Cancel</T></Pressable>
        <Pressable onPress={() => onConfirm(d)} style={[st.bigBtn, { flex: 2, height: 46 }]}><T s={15} f="b" c={C.on}>Confirm {yDate(d)}</T></Pressable>
      </View>
    </View>
  );
}
// One editor for every step: habit or to-do, which days (or own pace), what time, how long.
function SchedRow({ s, open, toggle, upd: raw, today = false, num = false, subs = false }) {
  const upd = (x, quiet = false) => { if (!quiet) springNext(); raw(x); }; // sections spring in and out as choices change
  const [picking, setPicking] = useState(false);
  const [cal, setCal] = useState(false), [pickLen, setPickLen] = useState(false);
  const habit = s.type === 'habit';
  const nd = free(s);
  const ti = NOW - WK; // today's index this week; earlier days are past
  const first = s.days.findIndex((v, j) => v && j >= ti);
  const often = habit ? (s.every === 'month' ? 'month' : 'week') : 'once';
  const setOften = (v) => upd(v === 'once' ? { type: 'todo', freq: 0, days: nd || anyDays(s) || monthly(s) ? D7() : D7(first >= 0 ? first : ti) }
    : v === 'week' ? { type: 'habit', every: 'week', freq: 0, days: s.days.some(Boolean) ? s.days : D7(1) } : { type: 'habit', every: 'month', dom: s.dom ?? 1 });
  const pace = (!habit && nd) || (often === 'week' && !!s.freq) || (often === 'month' && !s.dom);
  const DOM = [...Array.from({ length: 31 }, (_, i) => i + 1), 'last'];
  const later = !habit && !nd && !s.days.some(Boolean); // a to-do on a date past this week
  const howVal = habit ? (s.freq ? 'any' : s.days.every(Boolean) ? 'daily' : 'set') : nd ? 'pace' : later ? 'date' : 'day';
  const setHow = (v) => { springNext(); setCal(v === 'date'); if (v !== 'date') upd(v === 'any' ? { freq: s.freq || 3 } : v === 'daily' ? { freq: 0, days: [1, 1, 1, 1, 1, 1, 1] } : v === 'set' ? { freq: 0, days: nd || s.days.every(Boolean) ? D7(0, 2, 4) : s.days } : v === 'pace' ? { days: D7(), date: undefined } : { days: nd || later ? D7(ti) : s.days, date: undefined }); };
  // ponytail: to-dos are planned for this week only, so past days are greyed out; Sunday planning covers next week
  const tapDay = (i) => (habit ? upd({ days: s.days.map((v, j) => (j === i ? (v ? 0 : 1) : v)) }, true) : i >= ti && upd({ days: s.days[i] ? D7() : D7(i), date: undefined }, true));
  const timeOpts = [['Anytime', 'No set time'], ['Morning', 'Morning'], ['Afternoon', 'Afternoon'], ['Evening', 'Evening'], ['time', s.when === 'time' ? s.at : 'Pick a time']];
  const setTime = (v) => { upd({ when: v }); setPicking(v === 'time' ? !(s.when === 'time' && picking) : false); };
  return (
    <View style={[st.sched, open && { borderColor: C.accent, borderWidth: 1.5 }]}>
      <Pressable onPress={toggle} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          {open ? <TextInput value={s.name} onChangeText={(v) => upd({ name: v }, true)} returnKeyType="done" autoFocus={!s.name} placeholder="Name it" placeholderTextColor={C.muted}
            style={{ flex: 1, fontWeight: '700', fontSize: 15, color: C.ink, padding: 0, borderBottomWidth: 1, borderBottomColor: C.line }} />
            : <T s={15} f="b" style={{ flex: 1 }}>{s.name}</T>}
          <TypeTag type={s.type} every={s.every} daily={!s.freq && s.days?.every(Boolean)} />
          <T s={12} c={C.muted}>{open ? '▴' : '▾'}</T>
        </View>
        <View style={[st.sumChip, ownPace(s) && { backgroundColor: C.empty }]}>
          <T s={12} f="b" c={ownPace(s) ? C.muted : C.accent}>{summary(s)}</T>
        </View>
      </Pressable>
      {open && (
        <>
          {!today && (<>
          <Lbl>How often</Lbl>
          <Chips opts={[['once', 'Once'], ['week', 'Every week'], ['month', 'Every month']]} val={often} set={setOften} />
          <T s={12} c={C.muted} style={{ marginTop: 6 }}>{often === 'once' ? 'A to-do: done one time.' : often === 'week' ? 'A habit: comes back every week.' : 'Comes back every month, like a bill or a transfer.'}</T>
          {often === 'month' ? (
            <>
              <Lbl>Which day of the month</Lbl>
              <Chips opts={[['date', 'On a date'], ['any', 'Any day, my pace']]} val={s.dom ? 'date' : 'any'} set={(v) => upd({ dom: v === 'date' ? 1 : 0 })} />
              {!!s.dom && [0, 7, 14, 21, 28].map((r) => (
                <View key={r} style={{ flexDirection: 'row', gap: 5, marginTop: r ? 5 : 10 }}>
                  {Array.from({ length: 7 }, (_, j) => DOM[r + j]).map((d, j) => (d === undefined ? <View key={j} style={{ flex: 1 }} /> : (
                    <Pick key={j} on={s.dom === d} onPress={() => upd({ dom: d }, true)} style={[st.dayTog, s.dom === d && { backgroundColor: C.accent }]}>
                      <T s={13} f="m" c={s.dom === d ? C.white : C.ink}>{d === 'last' ? 'Last' : d}</T>
                    </Pick>
                  )))}
                </View>
              ))}
            </>
          ) : (<>
          <Lbl>{habit ? 'Which days' : 'When'}</Lbl>
          <Chips opts={habit ? [['daily', 'Every day'], ['set', 'Pick days'], ['any', 'Any days, my pace']] : [['day', 'This week'], ['date', later ? yDate(dt(s.date)) : 'Later date'], ['pace', 'Any time, my pace']]} val={howVal} set={setHow} />
          {cal && <DatePick value={later ? dt(s.date) : dt(Math.max(NOW, WK + 7))} min={dt(NOW)} onCancel={() => { springNext(); setCal(false); }} onConfirm={(d) => { upd({ days: D7(), date: dayNum(d.toLocaleDateString('en-CA')) }) /* num is a prop here */; setCal(false); }} />}
          {habit && !!s.freq && (
            <>
              <Lbl>Times a week</Lbl>
              <Chips opts={[1, 2, 3, 4, 5, 6, 7].map((n) => [n, n === 7 ? 'Every day' : `${n}x`])} val={s.freq} set={(v) => upd({ freq: v })} />
            </>
          )}
          {howVal !== 'any' && howVal !== 'pace' && howVal !== 'date' && !cal && (
            <View style={{ flexDirection: 'row', gap: 5, marginTop: 10 }}>
              {DAYS.map((d, i) => (
                <Pick key={i} on={!!s.days[i]} onPress={() => tapDay(i)} style={[st.dayTog, { height: 46 }, !habit && i < ti && { opacity: 0.35 }, s.days[i] && { backgroundColor: C.accent }]}>
                  <T s={13} f="m" c={s.days[i] ? C.white : C.ink}>{d}</T>
                  {!habit && <T s={10} c={s.days[i] ? C.tint : C.muted}>{dt(WK + i).getDate()}</T>}
                </Pick>
              ))}
            </View>
          )}
          </>)}
          </>)}
          {num && habit && !today && (
            <>
              <Lbl>When you check it off</Lbl>
              <Chips opts={[['no', 'Just check it'], ['yes', 'Ask for the number']]} val={s.asks ? 'yes' : 'no'} set={(v) => upd({ asks: v === 'yes' })} />
            </>
          )}
          {pace ? (
            <T s={12} c={C.muted} style={{ marginTop: 8 }}>No day on the calendar. It waits on the goal and in My Day's "Own pace" list until it's done{often === 'month' ? ', every month' : habit ? ', every week' : ''}. Pick "Set days" to put it on your days.</T>
          ) : (
            <>
              <Lbl>Time</Lbl>
              <Chips opts={timeOpts} val={s.when} set={setTime} />
              {s.when === 'time' && picking && (
                <IntoView>
                  <DateTimePicker mode="time" display="spinner" minuteInterval={1} value={fromAt(s.at)} themeVariant="light" textColor={C.ink}
                    onChange={(_e, d) => d && upd({ at: toAt(d) }, true)} style={{ height: 160 }} />
                  <Pressable onPress={() => { springNext(); setPicking(false); }} style={[st.bigBtn, { height: 46 }]}><T s={15} f="b" c={C.on}>Confirm {s.at}</T></Pressable>
                </IntoView>
              )}
              {s.when === 'time' && (
                <>
                  <Lbl>How long</Lbl>
                  <Chips opts={[...Object.keys(LEN).map((k) => [k, LEN[k]]), ['pick', LEN[s.len] ? 'Pick a length' : lenTxt(s.len)]]} val={pickLen || !LEN[s.len] ? 'pick' : s.len}
                    set={(v) => { springNext(); setPickLen(v === 'pick'); if (v !== 'pick') upd({ len: v }, true); }} />
                  {pickLen && (
                    <IntoView>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 12 }}>
                        {/* a stepper: iOS's countdown wheel ignores its starting value */}
                        <Pressable onPress={() => upd({ len: `${Math.max(5, lenMin(s.len) - 5)}m` }, true)} style={[st.bigBtn, { width: 64, height: 52 }]}><T s={24} f="b" c={C.on}>−</T></Pressable>
                        <T s={22} f="b">{lenTxt(s.len)}</T>
                        <Pressable onPress={() => upd({ len: `${Math.min(720, lenMin(s.len) + 5)}m` }, true)} style={[st.bigBtn, { width: 64, height: 52 }]}><T s={24} f="b" c={C.on}>+</T></Pressable>
                      </View>
                      <Pressable onPress={() => { springNext(); setPickLen(false); }} style={[st.bigBtn, { height: 46 }]}><T s={15} f="b" c={C.on}>Confirm {lenTxt(s.len)}</T></Pressable>
                    </IntoView>
                  )}
                </>
              )}
            </>
          )}
          {!habit && subs && ( // the item sheet has its own subtask list
            <>
              <Lbl>Subtasks</Lbl>
              {(s.subs || []).map((x) => (
                <View key={x.id} style={[st.ckRow, { gap: 10 }]}>
                  <T s={14} c={C.muted}>•</T>
                  <TextInput value={x.name} onChangeText={(v) => upd({ subs: s.subs.map((y) => (y.id === x.id ? { ...y, name: v } : y)) })}
                    onEndEditing={() => !x.name.trim() && upd({ subs: s.subs.filter((y) => y.id !== x.id) })} returnKeyType="done"
                    style={{ flex: 1, fontSize: 15, color: C.ink, padding: 0 }} />
                  <Pressable onPress={() => upd({ subs: s.subs.filter((y) => y.id !== x.id) })} hitSlop={10}><T s={15} c={C.muted}>✕</T></Pressable>
                </View>
              ))}
              <AddRow label="Add a subtask" onAdd={(n) => upd({ subs: [...(s.subs || []), { id: `sub-${Date.now()}`, name: n, done: false }] })} />
            </>
          )}
        </>
      )}
    </View>
  );
}

const Check = ({ on }) => (
  <View style={[st.ck, on && { backgroundColor: C.accent, borderColor: C.accent }]}>
    {on && <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M2.5 6.2l2.3 2.3 4.7-5" stroke={C.white} strokeWidth={1.8} fill="none" /></Svg>}
  </View>
);
function AddRow({ label, onAdd }) {
  const [v, setV] = useState('');
  const add = (t = v) => { if (t.trim()) { onAdd(t.trim()); setV(''); } };
  return (
    <View style={st.addRow}>
      <T s={18} c={C.accent}>+</T>
      <TextInput value={v} onChangeText={setV} onSubmitEditing={(e) => add(e.nativeEvent.text)} returnKeyType="done" placeholder={label}
        placeholderTextColor={C.muted} style={{ flex: 1, fontWeight: '500', fontSize: 15, color: C.ink }} />
      {!!v.trim() && <Pressable onPress={() => add()} hitSlop={8}><T s={14} f="b" c={C.accent}>Add</T></Pressable>}
    </View>
  );
}

function NewGoal({ init, focus = null, project = false, used = [], onCancel, onDone }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(focus ? 3 : 1); // tapping a step on Goals jumps straight to its editor
  const [name, setNameRaw] = useState(init?.name ?? '');
  const [kind, setKind] = useState(init?.kind ?? (project ? 'Finish' : 'Keep up'));
  const [picked, setPicked] = useState(!!init || project);
  const [num, setNum] = useState({ start: String(init?.start ?? 0), target: String(init?.target ?? ''), unit: init?.unit ?? '' });
  const [by, setBy] = useState(init?.by ?? null); // null = no date, done any time
  const [until, setUntil] = useState(init?.until ?? null); // null = no end
  const [cal, setCal] = useState(null); // which calendar is open: 'by' | 'until'
  const [often, setOften] = useState(init?.often ?? 5);
  const [ideasKey, setIdeasKey] = useState(undefined);
  const [steps, setSteps] = useState(init?.steps ?? []);
  const [open, setOpen] = useState(focus);
  const [color, setColor] = useState(init?.color ?? Math.max(0, PALETTE.findIndex((_, i) => !used.includes(i))));
  const [err, setErr] = useState('');
  const kbUp = useKeyboardUp();
  const host = useHostScroll();
  const setName = (v) => {
    setNameRaw(v); setErr('');
    const g = guess(v);
    if (!picked && g.kind !== 'Finish') setKind(g.kind);
    if (g.kind === 'Number') setNum((n) => ({ ...n, target: g.target, unit: g.unit }));
  };
  const upd = (id, patch) => setSteps((ss) => ss.map((s) => (s.id === id ? { ...s, ...('days' in patch && { date: undefined }), ...patch } : s)));
  const addStep = (type) => (n) => setSteps([...steps, mk(`own-${steps.length}-${n}`, n, type, type === 'habit' ? D7(1) : D7(), 'Anytime')]);
  const next = () => {
    if (step === 1) {
      if (!name.trim()) return setErr(project ? 'Name your project first.' : 'Name your goal first.');
      if (kind === 'Number' && !(+num.target > 0)) return setErr('Set a target number.');
      const key = guess(name).ideas;
      if (!init && key !== ideasKey) { // editing never swaps your steps for ideas
        setIdeasKey(key);
        const keep = kind === 'Keep up' ? (often === 7 ? D7(0, 1, 2, 3, 4, 5, 6) : often === 5 ? D7(0, 1, 2, 3, 4) : D7(0, 2, 4)) : null;
        const ideas = (IDEAS[key] || []).map((s) => (keep && s.type === 'habit' ? { ...s, days: keep } : s))
          // A suggested to-do on a day already past this week moves to today.
          .map((s) => (s.type === 'todo' && s.days.indexOf(1) >= 0 && s.days.indexOf(1) < NOW - WK ? { ...s, days: D7(NOW - WK) } : s));
        setSteps([...ideas, ...steps.filter((s) => s.id.startsWith('own'))]);
      }
      return setStep(2);
    }
    if (step === 2) { setSteps((ss) => ss.map((s) => ({ ...s, name: s.name.trim() })).filter((s) => s.name)); return setStep(3); } // a cleared name drops the step
    const named = steps.map((s) => ({ ...s, name: s.name.trim() })).filter((s) => s.name); // a name cleared in step 3 drops the step too
    onDone(placeGoal({ name: name.trim(), kind, ...num, often, by, until, color, planNext: false, prev: init }, named, new Set((init?.steps || []).map((s) => s.id))));
  };
  const heading = { 1: init ? (project ? 'Edit project' : 'Edit goal') : project ? "What's the project?" : 'What are you going for?', 2: project ? 'What needs doing?' : 'What gets you there?', 3: init ? 'Edit steps' : 'Plan this week' }[step];
  const numIn = (k, label) => (
    <View style={{ flex: 1, gap: 4 }}>
      <T s={12} c={C.muted}>{label}</T>
      <TextInput value={num[k]} onChangeText={(v) => { setNum({ ...num, [k]: k === 'unit' ? v : v.replace(/[^\d.]/g, '') }); setErr(''); }}
        keyboardType={k === 'unit' ? 'default' : 'decimal-pad'} placeholder={k === 'unit' ? '$, km, books' : '0'} placeholderTextColor={C.muted} style={st.numField} />
    </View>
  );
  // "No date" or a date you pick on a real calendar. Nothing is pre-picked.
  const dateField = (which, val, setVal, none) => (
    <>
      <Chips opts={[['none', none], ['pick', val ? longDate(val) : 'Pick a date']]} val={val || cal === which ? 'pick' : 'none'}
        set={(v) => { if (v === 'none') { setVal(null); setCal(null); } else setCal(cal === which ? null : which); }} />
      {cal === which && <DatePick value={val} min={dt(NOW)} onCancel={() => setCal(null)} onConfirm={(d) => { setVal(d); setCal(null); }} />}
    </>
  );
  const list = (type) => steps.filter((s) => s.type === type);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.sheet, paddingTop: 8 }]}>
      <View style={st.flowTop}>
        <Pressable onPress={() => (step === 1 ? onCancel() : setStep(step - 1))} hitSlop={12}>
          <T s={15} c={C.muted}>{step === 1 ? 'Cancel' : 'Back'}</T>
        </Pressable>
        <T s={13} c={C.muted}>{step} of 3</T>
      </View>
      {/* the sheet starts insets.top + 10 below the screen top, and KeyboardAvoidingView measures from its parent */}
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top + 10} style={{ flex: 1 }}>
      <ScrollCtx.Provider value={host.ctx}>
      <ScrollView {...host.props} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <T s={13} f="b" c={C.muted} style={{ marginTop: 8 }}>Today is {dt(NOW).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</T>
        <T s={26} f="b" style={{ marginTop: 4 }}>{heading}</T>
        {step === 1 && (
          <>
            <TextInput value={name} onChangeText={setName} returnKeyType="done" placeholder={project ? "Name your project" : "Name your goal"} placeholderTextColor={C.muted} style={st.field} />
            {!name && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {(project ? ['Move apartments', 'Launch the app', 'Plan the trip'] : EXAMPLES).map((e) => <Pressable key={e} onPress={() => setName(e)} style={st.chipOpt}><T s={13} c={C.muted}>{e}</T></Pressable>)}
              </View>
            )}
            {!!err && <T s={13} c="#A33A2E" style={{ marginTop: 8 }}>{err}</T>}
            <Lbl>Color</Lbl>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {PALETTE.map(([, bar], i) => (
                <Pressable key={i} onPress={() => setColor(i)} hitSlop={4} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: color === i ? 2 : 0, borderColor: C.ink }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: bar, alignItems: 'center', justifyContent: 'center' }}>
                    {color === i && <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M2.5 6.2l2.3 2.3 4.7-5" stroke={C.white} strokeWidth={1.8} fill="none" /></Svg>}
                  </View>
                </Pressable>
              ))}
            </View>
            <T s={12} c={C.muted} style={{ marginTop: 6 }}>Its habits and to-dos wear this color on My Day, your week and your month.</T>
            {project ? (
              <>
                <Lbl>By when</Lbl>
                {dateField('by', by, setBy, 'No date, any time')}
              </>
            ) : <Lbl>How will you know it's working?</Lbl>}
            {KINDS.filter(([k]) => !project && k !== 'Finish').map(([k, t, sub]) => (
              <View key={k} style={[st.opt, kind === k && st.optOn]}>
                <Pressable onPress={() => { setKind(k); setPicked(true); setErr(''); }} style={{ gap: 2 }}>
                  <T s={15} f="b">{t}</T>
                  <T s={13} c={C.muted}>{sub}</T>
                </Pressable>
                {kind === k && k === 'Number' && (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    {numIn('start', 'Start')}{numIn('target', 'Target')}{numIn('unit', 'Unit')}
                  </View>
                )}
                {kind === k && k !== 'Keep up' && (
                  <>
                    <Lbl>By when</Lbl>
                    {dateField('by', by, setBy, 'No date, any time')}
                  </>
                )}
                {kind === k && k === 'Keep up' && (
                  <>
                    <Lbl>How often</Lbl>
                    <Chips opts={[[7, 'Every day'], [5, '5 days a week'], [3, '3 days a week']]} val={often} set={setOften} />
                    <Lbl>Until</Lbl>
                    {dateField('until', until, setUntil, 'No end')}
                  </>
                )}
              </View>
            ))}
          </>
        )}
        {step === 2 && (
          <>
            <T s={14} c={C.muted} style={{ marginTop: 6 }}>{project ? 'The to-dos that finish it, and any habits that help.' : 'Most goals need both: habits you repeat, and to-dos you finish once.'} Tap a name to rename it.</T>
            {(project ? [['todo', 'To-dos', 'Add a to-do'], ['habit', 'Habits', 'Add a habit']] : [['habit', 'Habits', 'Add a habit'], ['todo', 'To-dos', 'Add a to-do']]).map(([type, title, add]) => (
              <View key={type} style={{ marginTop: 18 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                  <T s={16} f="b">{title}</T><TypeTag type={type} />
                </View>
                {list(type).map((s) => (
                  <View key={s.id} style={st.ckRow}>
                    <Pressable onPress={() => upd(s.id, { on: !s.on })} hitSlop={10}><Check on={s.on} /></Pressable>
                    <TextInput value={s.name} onChangeText={(v) => upd(s.id, { name: v })} returnKeyType="done"
                      style={{ flex: 1, fontWeight: '500', fontSize: 15, color: s.on ? C.ink : C.muted, padding: 0 }} />
                  </View>
                ))}
                <AddRow label={add} onAdd={addStep(type)} />
              </View>
            ))}
          </>
        )}
        {step === 3 && (
          <>
            <T s={14} c={C.muted} style={{ marginTop: 6 }}>{shortDate(dt(WK))} to {shortDate(dt(WK + 6))}. Habits come back on their own, weekly or monthly. Tap a step to set its days and time.</T>
            <View style={{ flexDirection: 'row', marginTop: 14, marginBottom: 6 }}>
              {DAYS.map((d, i) => (
                <View key={i} style={[{ flex: 1, alignItems: 'center', paddingVertical: 4, borderRadius: 10 }, WK + i === NOW && { backgroundColor: C.accent }]}>
                  <T s={11} c={WK + i === NOW ? C.tint : C.muted}>{d}</T>
                  <T s={14} f="b" c={WK + i === NOW ? C.white : C.ink}>{dt(WK + i).getDate()}</T>
                </View>
              ))}
            </View>
            <View style={{ gap: 10, marginTop: 6 }}>
              {steps.filter((s) => s.on).map((s) => (
                <SchedRow key={s.id} s={s} open={open === s.id} toggle={() => { springNext(); setOpen(open === s.id ? null : s.id); }} upd={(p) => upd(s.id, p)} num={kind === 'Number'} subs />
              ))}
              {!steps.some((s) => s.on) && <T s={14} c={C.muted}>No steps yet. Go back to add a habit or a to-do.</T>}
            </View>
          </>
        )}
      </ScrollView>
      </ScrollCtx.Provider>
      <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: kbUp ? 10 : Math.max(insets.bottom, 16) }}>
        <Pressable onPress={kbUp ? Keyboard.dismiss : next} style={st.bigBtn}><T s={16} f="b" c={C.on}>{kbUp ? 'Done' : step === 3 ? (init ? 'Save changes' : 'Add to my week') : 'Next'}</T></Pressable>
      </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ---------- Rhythm as the data view (Dec 15, round 7: this week vs last week, per goal) ---------- */
// Read-only. Goals = the plan you act on; Rhythm = is each goal going better or worse than last week.
const VERDICT = { Better: ['#E2EAD9', '#3F6A3B'], Same: ['#EEEBE4', '#6B665C'], Slipping: ['#F6E3DF', '#9A3B2C'] };
const LIGHT_V = JSON.parse(JSON.stringify(VERDICT));
const DARK_V = { Better: ['rgba(45,184,136,0.18)', '#5FD3A4'], Same: ['rgba(255,255,255,0.10)', '#C9C5BC'], Slipping: ['rgba(232,96,60,0.18)', '#F08A6A'] };
// ponytail: mutates module colours in place and rebuilds styles; fine for a spike, a real build wants a theme context
function applyLook(mode) {
  if (LOOK.mode === mode) return;
  const dark = mode === 'mountain', frost = mode === 'frost';
  Object.assign(LOOK, { mode, dark, frost });
  Object.assign(C, dark ? DARK_C : frost ? FROST_C : LIGHT_C);
  PALETTE.forEach((p, i) => { p[0] = dark ? DARK_INK[i] + '55' : frost ? FROST_INK[i] + '2E' : LIGHT_P[i][0]; p[1] = dark ? DARK_INK[i] : frost ? FROST_INK[i] : LIGHT_P[i][1]; });
  SAND[0] = dark ? 'rgba(255,255,255,0.10)' : frost ? 'rgba(20,24,34,0.07)' : LIGHT_P[8][0]; SAND[1] = dark ? '#C9C3B6' : frost ? '#8A8F9B' : LIGHT_P[8][1];
  Object.keys(VERDICT).forEach((k) => { VERDICT[k] = dark ? DARK_V[k] : LIGHT_V[k]; });
  st = mkSt();
}
const weekKeys = (steps, from, to) => {
  const keys = [];
  for (let n = from; n <= to; n++) steps.forEach((s) => occurs(s, n) && keys.push(`${n}|${s.id}`));
  return keys;
};
/* ---------- Rhythm L2 (Dec 16): one big card per goal you swipe through, everything listed under it ---------- */
const logDay = (l) => l.day ?? NOW;
const tagTone = (tag) => VERDICT[/^(On track|Ahead|Done)$/.test(tag) ? 'Better' : /behind|slipping/i.test(tag) ? 'Slipping' : 'Same'];
function rhythmOf(g, steps, tone, checks) {
  const base = { g, name: g.name, tone };
  if (g.kind === 'Number') {
    const ng = numberize(g), log = [...g.log].reverse(); // oldest first
    if (g.target < g.start) {
      const now = log.length ? log[log.length - 1].n : g.start;
      const lastD = log.length ? logDay(log[log.length - 1]) : NOW, span = log.length > 1 ? lastD - logDay(log[0]) : 0;
      const perDay = span > 0 ? (log[0].n - now) / span : 0;
      const eta = perDay > 0 && now > g.target ? lastD + Math.ceil((now - g.target) / perDay) : null;
      return { ...base, type: 'down', big: commas(now), of: g.unit, value: fmt(now, g.unit), log, eta, tag: now <= g.target || perDay > 0 ? 'On track' : `${fmt(now - g.target, g.unit)} to go`,
        sub: `${fmt(Math.max(0, g.start - now), g.unit)} down · ${fmt(Math.max(0, now - g.target), g.unit)} to go`,
        note: now <= g.target ? 'You hit your goal' : eta ? `At this pace you hit ${fmt(g.target, g.unit)} around ${shortDate(dt(eta))}` : 'Log a few more times to see your pace',
        action: /^(lb|kg)$/.test(g.unit) ? 'Log weight' : 'Log a number' };
    }
    const total = g.start + g.log.reduce((a, l) => a + l.n, 0);
    const from = log.length ? logDay(log[0]) : NOW;
    const elapsed = g.by ? (NOW - from) / Math.max(1, num(g.by) - from) : 0;
    return { ...base, type: 'up', big: fmt(total, g.unit), of: `of ${fmt(g.target, g.unit)}`, value: fmt(total, g.unit), pct: ng.pct, tag: ng.pct >= elapsed ? 'On track' : 'Behind',
      sub: `${fmt(Math.max(0, g.target - total), g.unit)} to go${g.by ? ` · by ${shortDate(g.by)}` : ''}`, action: g.unit === '$' ? 'Add money' : 'Add to it',
      note: total >= g.target ? 'You hit your goal' : g.by && num(g.by) > NOW ? `About ${fmt(Math.ceil((g.target - total) / ((num(g.by) - NOW) / 7)), g.unit)} a week gets you there` : null };
  }
  if (isProject(g)) {
    const key = (s) => `${s.date ?? 'pace'}|${s.id}`;
    const tds = steps.filter((s) => s.on && s.type === 'todo').sort((a, b) => (a.date ?? 99) - (b.date ?? 99));
    const done = tds.filter((s) => isDone(checks, key(s))).length;
    const late = tds.filter((s) => s.date != null && s.date < NOW && !isDone(checks, key(s))).length;
    const next = tds.find((s) => !isDone(checks, key(s)));
    const end = g.by ? num(g.by) : Math.max(NOW + 1, ...tds.map((s) => s.date ?? 0));
    // Dec 18: pace = share of to-dos done vs share of the time from start to due date used up
    const start = Math.min(g.made ?? NOW, tds[0]?.date ?? NOW, NOW), dPct = tds.length ? Math.round((100 * done) / tds.length) : 0;
    const tPct = g.by && end > start ? Math.round((100 * Math.min(NOW - start, end - start)) / (end - start)) : null;
    const rate = done / Math.max(1, NOW - start), eta = done && done < tds.length ? NOW + Math.ceil((tds.length - done) / rate) : null;
    const pace = !tds.length ? null : done === tds.length ? 'Done' : tPct == null ? (late ? `${late} behind` : 'On pace') : dPct - tPct >= 10 ? 'Ahead' : tPct - dPct >= 10 ? 'Behind' : 'On pace';
    return { ...base, type: 'project', big: `${done}`, of: `of ${tds.length} to-do${tds.length === 1 ? '' : 's'} done`, value: `${dPct}%`, tds, key, end, start, dPct, tPct, eta, late,
      tag: pace, action: 'Open project',
      sub: [g.by && `${Math.max(0, end - NOW)} days left`, next && `Next: ${next.name}${next.date ? `, ${shortDate(dt(next.date))}` : ''}`].filter(Boolean).join(' · ') };
  }
  // Keep up goals and loose habits: habit check-ins this month. Today's open ones aren't misses yet.
  const hs = steps.filter((s) => s.type === 'habit');
  const counted = (ks) => ks.filter((k) => +k.split('|')[0] < NOW || isDone(checks, k));
  const keys = counted(weekKeys(hs, MS, NOW));
  const nameOf = Object.fromEntries(hs.map((s) => [s.id, s.name]));
  const [d, t] = tally(keys, checks), rate = t ? d / t : 0;
  const mon = NOW - wd(NOW);
  const weeks = [21, 14, 7, 0].map((b) => { const [a, z] = tally(counted(weekKeys(hs, mon - b, Math.min(mon - b + 6, NOW))), checks); return { label: shortDate(dt(mon - b)), v: z ? a / z : 0 }; });
  const miss = {};
  keys.filter((k) => !isDone(checks, k)).forEach((k) => { const m = nameOf[k.split('|')[1]]; miss[m] = (miss[m] || 0) + 1; });
  const [worst, times] = Object.entries(miss).sort((x, y) => y[1] - x[1])[0] || [];
  return { ...base, type: 'habit', big: `${Math.round(rate * 100)}%`, of: 'of check-ins done this month', value: `${Math.round(rate * 100)}%`, weeks,
    tag: !t ? null : rate >= 0.7 ? 'On track' : 'Slipping', action: g.loose ? 'Open habit' : 'Open goal',
    sub: t ? `${d} of ${t} since ${shortDate(dt(MS))}${times >= 2 ? ` · Missed most: ${worst}` : ''}` : 'Nothing planned yet this month' };
}
function RVisual({ r, w }) {
  const [light, strong] = r.tone;
  if (r.type === 'up') return (
    <View style={{ height: 18, borderRadius: 9, backgroundColor: light, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(r.pct * 100)}%`, height: '100%', borderRadius: 9, backgroundColor: strong }} />
    </View>
  );
  if (r.type === 'habit') return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {r.weeks.map((x, k) => (
        <View key={x.label} style={{ flex: 1, gap: 6 }}>
          <View style={{ height: 64, borderRadius: 10, backgroundColor: light, justifyContent: 'flex-end', overflow: 'hidden' }}>
            <View style={{ height: `${Math.round(x.v * 100)}%`, borderRadius: 10, backgroundColor: strong, opacity: k === 3 ? 1 : 0.5 }} />
          </View>
          <T s={11} c={C.muted} style={{ textAlign: 'center' }}>{k === 3 ? 'This week' : x.label}</T>
        </View>
      ))}
    </View>
  );
  if (r.type === 'project') {
    const at = (n) => `${(100 * (Math.min(Math.max(n, r.start), r.end) - r.start)) / Math.max(1, r.end - r.start)}%`;
    return (
      <View style={{ height: 52 }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 22, height: 4, borderRadius: 2, backgroundColor: light }} />
        <View style={{ position: 'absolute', left: 0, width: at(NOW), top: 22, height: 4, borderRadius: 2, backgroundColor: strong }} />
        {r.tds.filter((s) => s.date != null).map((s) => {
          const ok = isDone(r.checks, r.key(s)), late = !ok && s.date < NOW;
          return <View key={s.id} style={{ position: 'absolute', left: at(s.date), top: 17, marginLeft: -7, width: 14, height: 14, borderRadius: 7, borderWidth: 2.5,
            borderColor: late ? MISS : strong, backgroundColor: ok ? strong : '#FFFFFF' }} />;
        })}
        <View style={{ position: 'absolute', left: at(NOW), top: 0, marginLeft: NOW <= r.start ? 0 : -30, width: 60, alignItems: NOW <= r.start ? 'flex-start' : 'center' }}><T s={10} f="k" c={C.accent} numberOfLines={1}>Today</T></View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between' }}>
          <T s={11} c={C.muted}>{shortDate(dt(r.start))}</T><T s={11} c={C.muted}>{r.g.by ? 'Due ' : ''}{shortDate(dt(r.end))}</T>
        </View>
      </View>
    );
  }
  // down: the logged numbers, then a dashed line to the goal at today's pace
  const g = r.g, h = 76, pts = r.log.map((l) => [logDay(l), l.n]);
  if (!pts.length) pts.push([NOW, g.start]);
  const x0 = pts[0][0], x1 = Math.max(r.eta ?? pts[pts.length - 1][0], pts[pts.length - 1][0] + 1, x0 + 1);
  const lo = g.target - (g.start - g.target) * 0.1, hi = Math.max(g.start, ...pts.map((q) => q[1]));
  const X = (n) => 6 + ((w - 12) * (n - x0)) / (x1 - x0), Y = (v) => 6 + ((h - 12) * (hi - v)) / (hi - lo);
  const last = pts[pts.length - 1];
  return (
    <View>
      <Svg width={w} height={h}>
        <Path d={`M0 ${Y(g.target)} H${w}`} stroke={light} strokeWidth={2} strokeDasharray="4 5" />
        {r.eta && <Path d={`M${X(last[0])} ${Y(last[1])} L${X(r.eta)} ${Y(g.target)}`} stroke={strong} strokeWidth={2.5} strokeDasharray="5 6" strokeLinecap="round" opacity={0.5} />}
        {pts.length > 1 && <Path d={pts.map((q, k) => `${k ? 'L' : 'M'}${X(q[0])} ${Y(q[1])}`).join(' ')} stroke={strong} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {pts.map((q) => <Circle key={q[0]} cx={X(q[0])} cy={Y(q[1])} r={4.5} fill="#FFFFFF" stroke={strong} strokeWidth={2.5} />)}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        <T s={11} c={C.muted}>{shortDate(dt(x0))}</T><T s={11} c={C.muted}>Goal {fmt(g.target, g.unit)}</T>
      </View>
    </View>
  );
}
/* ---------- Rhythm (Dec 18): a week or month you step back through. Days done or missed, no shading. ---------- */
const DONE_ONE = (checks, s, d) => isDone(checks, `${d}|${s.id}`);
// Habit days that count: past days it was due, and today once it's done.
const dueDays = (s, days, checks) => days.filter((d) => d <= NOW && occurs(s, d) && (d < NOW || DONE_ONE(checks, s, d)));
function DayCell({ s, d, checks, tone, size }) {
  const done = DONE_ONE(checks, s, d), due = occurs(s, d), r = Math.round(size * 0.3);
  if (done) return <View style={{ width: size, height: size, borderRadius: r, backgroundColor: tone[1], alignItems: 'center', justifyContent: 'center' }}><T s={size * 0.5} f="b" c="#FFFFFF">✓</T></View>;
  if (!due) return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: C.line }} /></View>;
  if (d >= NOW) return <View style={{ width: size, height: size, borderRadius: r, borderWidth: 1.5, borderColor: d === NOW ? tone[1] : C.line }} />;
  return <View style={{ width: size, height: size, borderRadius: r, borderWidth: 1.5, borderColor: MISS, alignItems: 'center', justifyContent: 'center' }}><T s={size * 0.45} f="b" c={MISS}>✕</T></View>;
}
function DayCells({ s, days, checks, tone, size, gap }) {
  const cells = [...Array(wd(days[0])).fill(null), ...days]; // the month grid starts on its weekday
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 7 * size + 6 * gap, gap }}>
      {size < 24 && DN.map((x) => <T key={x} s={9} f="b" c={C.muted} style={{ width: size, textAlign: 'center' }}>{x[0]}</T>)}
      {cells.map((d, i) => (d == null ? <View key={`p${i}`} style={{ width: size, height: size }} /> : <DayCell key={d} s={s} d={d} checks={checks} tone={tone} size={size} />))}
    </View>
  );
}
function Stat({ big, label, sub, c = C.ink }) {
  return (
    <View style={[st.pGroup, { flex: 1, marginHorizontal: 0, paddingVertical: 12, paddingHorizontal: 12 }]}>
      <T s={24} f="b" c={c}>{big}</T>
      <T s={12} f="b">{label}</T>
      {sub ? <T s={11} c={C.muted}>{sub}</T> : null}
    </View>
  );
}
function TodoLine({ s, g, checks, last, onPress, pick }) {
  const done = DONE_ONE(checks, s, s.date), late = !done && s.date < NOW, tone = toneOf(g, s);
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      {pick ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone[1] }} />
        : <View style={{ width: 20, height: 20, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? tone[1] : 'transparent', borderWidth: done ? 0 : 1.5, borderColor: late ? MISS : C.line }}>
          <T s={11} f="b" c={done ? '#FFFFFF' : MISS}>{done ? '✓' : late ? '✕' : ''}</T></View>}
      <View style={{ flex: 1 }}>
        <T s={15} f="m" numberOfLines={1}>{s.name}</T>
        <T s={12} c={late ? MISS : C.muted} numberOfLines={1}>{[pick ? `Was ${shortDate(dt(s.date))}` : s.date === NOW ? 'Today' : shortDate(dt(s.date)), g?.name].filter(Boolean).join(' · ')}</T>
      </View>
      {pick ? <View style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: C.ink }}><T s={12} f="b" c="#FFFFFF">Pick a date</T></View> : <T s={15} f="b" c={C.muted}>›</T>}
    </Pressable>
  );
}
// Dec 18: "Your day" sun wave. ponytail: baseline from scheduled times; swap in real check times once to-dos store done_at.
const SUN = '#F2A33A';
function dayWave(goals, loose, checks, days) {
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const done = Array(18).fill(0), miss = Array(18).fill(0), plan = Array(18).fill(0);
  const bin = (m) => Math.max(0, Math.min(17, Math.floor(m / 60) - 6));
  days.forEach((d) => itemsOn(goals, loose, d).forEach((i) => { if (i.min < 1440) plan[bin(i.min)]++; }));
  days.filter((d) => d <= NOW).forEach((d) => itemsOn(goals, loose, d).forEach((i) => {
    if (i.min >= 1440) return; // Anytime has no hour
    const ok = isDone(checks, i.key);
    if (!ok && d === NOW && i.min > nowMin) return; // still to come today
    (ok ? done : miss)[bin(i.min)]++;
  }));
  const band = (x, y) => { let dn = 0, t = 0; for (let k = x; k < y; k++) { dn += done[k]; t += done[k] + miss[k]; } return t ? Math.round((100 * dn) / t) : null; };
  const bands = [['Morning', band(0, 6)], ['Afternoon', band(6, 11)], ['Evening', band(11, 18)]];
  const real = done.reduce((t, v) => t + v, 0) >= 3;
  // real: how often you finish what's set for that hour (damped when only 1 item); else how much you plan then
  let curve = real ? done.map((v, k) => (v + miss[k] ? (v / (v + miss[k])) * Math.min(1, (v + miss[k]) / 2) : null)) : plan.map((v) => v || null);
  const has = curve.map((v, k) => (v != null ? k : -1)).filter((k) => k >= 0);
  curve = curve.map((v, k) => { // fill gaps between hours that have data so it reads as one wave
    if (v != null || !has.length || k < has[0] || k > has[has.length - 1]) return v ?? 0;
    const l = Math.max(...has.filter((h) => h < k)), r = Math.min(...has.filter((h) => h > k));
    return curve[l] + ((curve[r] - curve[l]) * (k - l)) / (r - l);
  });
  const peak = curve.indexOf(Math.max(...curve)), any = curve.some(Boolean);
  const scored = bands.filter((b) => b[1] != null), low = scored.length > 1 ? scored.reduce((x, y) => (y[1] < x[1] ? y : x)) : null;
  return { done: curve, real, bands, peak, any, low: real && low && low[1] < 70 ? low[0] : null };
}
const hourTxt = (b) => { const h = b + 6; return `${h % 12 || 12} ${h < 12 || h === 24 ? 'AM' : 'PM'}`; };
function YourDay({ goals, loose, checks, days, w }) {
  const { done, real, bands, peak, any, low } = dayWave(goals, loose, checks, days);
  const H = 120, base = 100, max = Math.max(...done) || 1;
  const sm = done.map((v, i) => (done[i - 1] ?? v) * 0.25 + v * 0.5 + (done[i + 1] ?? v) * 0.25);
  const pts = sm.map((v, i) => [6 + (i * (w - 12)) / 17, base - (v / max) * 70]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const cx = (pts[i - 1][0] + pts[i][0]) / 2; d += ` C${cx},${pts[i - 1][1]} ${cx},${pts[i][1]} ${pts[i][0]},${pts[i][1]}`; }
  const pk = pts[peak], bx = [0, 6, 11, 18].map((k) => (k * w) / 18);
  return (
    <View style={[st.pGroup, { paddingVertical: 14, marginTop: 10 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T s={15} f="b">Your day</T>
        <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: C.seg }}><T s={11} f="b" c={C.muted}>{real ? 'From your check-offs' : 'From your schedule'}</T></View>
      </View>
      <T s={20} f="b" style={{ marginTop: 8 }}>{!any ? 'Add times to see your day' : real ? `You shine at ${hourTxt(peak)}` : `Your day peaks at ${hourTxt(peak)}`}</T>
      {!real && any && <T s={13} c={C.muted}>Based on when you plan things. Check things off and it learns.</T>}
      {low && <T s={13} c={C.muted}>{low === 'Morning' ? 'Mornings' : low === 'Afternoon' ? 'Afternoons' : 'Evenings'} are when things slip</T>}
      <Svg width={w} height={H} style={{ marginTop: 8 }}>
        {[0, 1, 2].map((k) => <Rect key={k} x={bx[k] + 2} y={10} width={bx[k + 1] - bx[k] - 4} height={base - 10} rx={10} fill={bands[k][0] === low ? MISS : C.seg} opacity={bands[k][0] === low ? 0.1 : 1} />)}
        {any && <Path d={`${d} L${pts[17][0]},${base} L${pts[0][0]},${base} Z`} fill={SUN} opacity={0.22} />}
        {any && <Path d={d} stroke={SUN} strokeWidth={3} strokeLinecap="round" fill="none" />}
        {any && <G>
          <Circle cx={pk[0]} cy={pk[1] - 14} r={8} fill={SUN} />
          {Array.from({ length: 8 }, (_, r) => { const a = (r * Math.PI) / 4; return <Path key={r} d={`M${pk[0] + Math.cos(a) * 11.5},${pk[1] - 14 + Math.sin(a) * 11.5} L${pk[0] + Math.cos(a) * 15},${pk[1] - 14 + Math.sin(a) * 15}`} stroke={SUN} strokeWidth={2} strokeLinecap="round" />; })}
        </G>}
        <Path d={`M0,${base} L${w},${base}`} stroke={C.line} strokeWidth={1} />
      </Svg>
      <View style={{ flexDirection: 'row' }}>
        {bands.map(([name, pct]) => (
          <View key={name} style={{ flex: 1, alignItems: 'center' }}>
            <T s={12} c={C.muted}>{name}</T>
            <T s={16} f="b" c={name === low ? MISS : C.ink}>{pct == null ? '–' : `${pct}%`}</T>
          </View>
        ))}
      </View>
    </View>
  );
}
function ProjectOpen({ r }) {
  const isD = (x) => isDone(r.checks, r.key(x)), dn = r.tds.filter(isD), up = r.tds.filter((x) => !isD(x));
  const head = r.tag === 'Done' ? 'All done. Nice work.' : r.eta ? `At this pace you finish ${shortDate(dt(r.eta))}` : 'Finish a to-do to see when you\'ll be done';
  const late = r.eta && r.tPct != null && r.eta > r.end ? r.eta - r.end : 0;
  const line = (x, k, done) => (
    <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
      <T s={14} f="b" c={done ? r.tone[1] : x.date != null && x.date < NOW ? MISS : C.muted} style={{ width: 16 }}>{done ? '✓' : '○'}</T>
      <T s={15} style={{ flex: 1 }} numberOfLines={1}>{x.name}</T>
      <T s={13} c={!done && x.date != null && x.date < NOW ? MISS : C.muted}>{done ? 'Done' : x.date == null ? 'No date' : x.date === NOW ? 'Today' : shortDate(dt(x.date))}</T>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <View style={{ backgroundColor: C.seg, borderRadius: 14, padding: 12, gap: 2 }}>
        <T s={17} f="b">{head}</T>
        {r.tPct != null && r.tag !== 'Done' && <T s={13} c={late ? MISS : C.muted}>{late ? `${late} days after your ${shortDate(dt(r.end))} due date` : `Due ${shortDate(dt(r.end))} · ${Math.max(0, r.end - NOW)} days left`}</T>}
      </View>
      {up.length > 0 && <View><T s={12} f="b" c={C.muted} style={{ letterSpacing: 0.6 }}>COMING UP · {up.length}</T>{up.map((x, k) => line(x, k, false))}</View>}
      {dn.length > 0 && <View><T s={12} f="b" c={C.muted} style={{ letterSpacing: 0.6 }}>DONE · {dn.length}</T>{dn.map((x, k) => line(x, k, true))}</View>}
    </View>
  );
}
const fracOf = (r) => (r.type === 'habit' && r.value.endsWith('%') ? parseInt(r.value) / 100 : r.type === 'project' && r.tds.length ? r.tds.filter((x) => isDone(r.checks, r.key(x))).length / r.tds.length : r.type === 'up' && r.pct != null ? Math.min(1, r.pct / (r.pct > 1 ? 100 : 1)) : null);
function Rhythm({ go, goals, loose, checks, onAmount, onEdit, onItem, n, setN }) {
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState('week');
  const [openG, setOpenG] = useState(null), [openL, setOpenL] = useState(null);
  const at = Math.min(n, NOW), d0 = dt(at);
  const a = mode === 'week' ? at - wd(at) : at - d0.getDate() + 1;
  const z = mode === 'week' ? a + 6 : a + new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate() - 1;
  const days = Array.from({ length: z - a + 1 }, (_, i) => a + i), cur = z >= NOW;
  const all = [...goals.flatMap((g) => g.steps.filter((s) => s.on).map((s) => ({ s, g }))), ...loose.filter((s) => s.on).map((s) => ({ s, g: null }))];
  const habits = all.filter(({ s }) => s.type === 'habit' && s.only == null && days.some((d) => occurs(s, d) || DONE_ONE(checks, s, d)))
    .map((x) => { const due = dueDays(x.s, days, checks); return { ...x, due: due.length, done: due.filter((d) => DONE_ONE(checks, x.s, d)).length, any: days.filter((d) => DONE_ONE(checks, x.s, d)).length }; });
  const todos = all.filter(({ s }) => s.type === 'todo' && s.date >= a && s.date <= z).sort((x, y) => x.s.date - y.s.date);
  const late = all.filter(({ s }) => s.type === 'todo' && s.date != null && s.date < NOW && !DONE_ONE(checks, s, s.date)).sort((x, y) => y.s.date - x.s.date);
  const hd = habits.reduce((t, h) => t + h.done, 0), ht = habits.reduce((t, h) => t + h.due, 0);
  const td = todos.filter(({ s }) => DONE_ONE(checks, s, s.date)).length;
  const rows = goals.map((g) => {
    const r = { ...rhythmOf(g, g.steps, PALETTE[g.color], checks), checks };
    if (r.type === 'habit') { // keep-up goals read the period you're looking at
      const hs = habits.filter((h) => h.g === g), dn = hs.reduce((t, h) => t + h.done, 0), tt = hs.reduce((t, h) => t + h.due, 0);
      Object.assign(r, { value: tt ? `${Math.round((100 * dn) / tt)}%` : 'Nothing due', tag: tt ? (dn / tt >= 0.7 ? 'On track' : 'Slipping') : null, sub: tt ? `${dn} of ${tt} habit days done` : r.sub });
    }
    return r;
  });
  const score = (d) => { const xs = itemsOn(goals, loose, d); return xs.length ? xs.filter((i) => isDone(checks, i.key)).length / xs.length : -1; };
  const best = days.filter((d) => d <= NOW && score(d) > 0).reduce((x, d) => (x == null || score(d) > score(x) ? d : x), null);
  const onTrack = [rows.filter((r) => r.tag && !/behind|slipping/i.test(r.tag)).length, rows.filter((r) => r.tag).length];
  const left = days.filter((d) => (cur ? d >= NOW : true)).map((d) => [d, itemsOn(goals, loose, d).filter((i) => !isDone(checks, i.key))]).filter(([, xs]) => xs.length);
  const big = mode === 'week' ? Math.floor((width - 48 - 32 - 6 * 6) / 7) : 18, gap = mode === 'week' ? 6 : 4;
  const go_ = (d) => setN(Math.min(d, NOW));
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: DOCK_SPACE }}>
      <Header kicker="Are you on track?" title="Rhythm" />
      {!goals.length && !loose.length ? <Empty kind="rhythm" style={{ marginHorizontal: 24, marginTop: 20 }} title="Find your rhythm" line="Add a goal or habit to see how it's going." action="Go to Plans" onPress={() => go('goals')} /> : <>
      <Seg tone={creamTone('rhythm')} opts={[['week', 'Week'], ['month', 'Month']]} val={mode} set={setMode} />
      <Stepper view={mode} n={at} setN={go_} />
      <View style={[st.pGroup, { paddingVertical: 14, marginTop: 14 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T s={15} f="b">How you did</T>
          {best != null && <T s={12} c={C.muted}>Best day: {DN[wd(best)]}</T>}
        </View>
        {[['Habits', hd, ht, PALETTE[3][1], PALETTE[3][0]], ['To-dos', td, todos.length, PALETTE[0][1], PALETTE[0][0]]].map(([label, x, y, c, bg]) => (
          <View key={label} style={{ marginTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <T s={15} f="b" style={{ flex: 1 }}>{label}</T>
              <T s={15} f="b">{x} of {y}</T>
              <T s={15} f="b" c={c} style={{ width: 48, textAlign: 'right' }}>{y ? `${Math.round((100 * x) / y)}%` : '–'}</T>
            </View>
            <View style={{ height: 12, borderRadius: 6, backgroundColor: bg, marginTop: 6, overflow: 'hidden' }}>
              <View style={{ width: `${y ? (100 * x) / y : 0}%`, height: '100%', borderRadius: 6, backgroundColor: c }} />
            </View>
          </View>
        ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
          <T s={13} c={C.muted}>{onTrack[1] ? `${onTrack[0]} of ${onTrack[1]} goals on track` : 'No goals yet'}</T>
          <T s={13} c={late.length ? MISS : C.muted}>{late.length ? `${late.length} need a date` : 'All dated'}</T>
        </View>
      </View>
      <YourDay goals={goals} loose={loose} checks={checks} days={days} w={width - 48 - 32} />
      {late.length > 0 && <>
        <PLabel>These need a new date · {late.length}</PLabel>
        <View style={st.pGroup}>{late.map((x, k) => <TodoLine key={x.s.id} {...x} checks={checks} pick last={k === late.length - 1} onPress={() => onItem(x.s, x.g)} />)}</View>
      </>}
      {rows.length > 0 && <>
        <PLabel>Goals and projects</PLabel>
        <View style={st.pGroup}>
          {rows.map((r, k) => {
            const tg = r.tag && tagTone(r.tag), open = openG === r.g.id, numeric = r.type === 'up' || r.type === 'down';
            return (
              <Pressable key={r.g.id} onPress={() => { springNext('opacity'); setOpenG(open ? null : r.g.id); }} style={{ paddingVertical: 14, gap: 12, borderBottomWidth: k < rows.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.tone[1] }} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <T s={16} f="b" numberOfLines={1}>{r.name}</T>
                    {fracOf(r) != null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: r.tone[0] }}><View style={{ width: `${fracOf(r) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: r.tone[1] }} />{r.type === 'project' && r.tPct != null && r.tag !== 'Done' && <View style={{ position: 'absolute', left: `${r.tPct}%`, top: -4, width: 2.5, height: 16, borderRadius: 1, backgroundColor: C.ink }} />}</View>
                      <T s={14} f="b" c={r.tone[1]}>{r.value}</T>
                    </View> : <T s={14} f="b" c={C.muted} numberOfLines={1}>{r.value}</T>}
                    {r.type === 'project' && r.tPct != null && r.tag !== 'Done' && <T s={13} c={C.muted} numberOfLines={1}>{r.dPct}% done · should be at {r.tPct}%</T>}
                  </View>
                  {tg && <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: tg[0] }}><T s={13} f="b" c={tg[1]}>{r.tag}</T></View>}
                  <T s={12} c={C.muted}>{open ? '▴' : '▾'}</T>
                </View>
                {open && <>
                  {r.type === 'project' && <ProjectOpen r={r} />}
                  {r.type !== 'habit' && r.type !== 'project' && <RVisual r={r} w={width - 48 - 32} />}
                  {r.type === 'habit' && habits.filter((h) => h.g === r.g).map((h) => (
                    <View key={h.s.id} style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <T s={15} f="b">{h.s.name}</T>
                        <T s={14} f="b" c={h.due && h.done / h.due < 0.7 ? MISS : C.muted}>{h.due ? `${h.done} of ${h.due}` : ''}</T>
                      </View>
                      <DayCells s={h.s} days={days} checks={checks} tone={r.tone} size={big} gap={gap} />
                    </View>
                  ))}
                  {r.type !== 'project' && <T s={14} c={C.ink} style={{ lineHeight: 20 }}>{r.sub}</T>}
                  {r.note && <T s={13} f="m" style={{ lineHeight: 18, marginTop: -6 }}>{r.note}</T>}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {numeric && <Pressable onPress={() => onAmount(r.g)} style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: r.tone[1], alignItems: 'center', justifyContent: 'center' }}><T s={14} f="b" c="#FFFFFF">+ {r.action}</T></Pressable>}
                    <Pressable onPress={() => onEdit(r)} style={{ flex: 1, height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}><T s={14} f="b">Edit {isProject(r.g) ? 'project' : 'goal'}</T></Pressable>
                  </View>
                </>}
              </Pressable>
            );
          })}
        </View>
      </>}
      <PLabel>{cur ? `Still to do this ${mode}` : `Missed that ${mode}`}</PLabel>
      {cur && <T s={13} c={C.muted} style={{ marginTop: -4, marginBottom: 6 }}>Only what isn't checked off yet.</T>}
      <View style={st.pGroup}>
        {!left.length && <T s={14} c={C.muted} style={{ paddingVertical: 14 }}>{cur ? 'Nothing left. Nice.' : 'Nothing missed.'}</T>}
        {left.map(([d, xs], k) => (
          <Pressable key={d} onPress={() => { springNext('opacity'); setOpenL(openL === d ? null : d); }} style={{ paddingVertical: 14, gap: 8, borderBottomWidth: k < left.length - 1 ? 1 : 0, borderBottomColor: C.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T s={15} f="m" c={d === NOW ? C.accent : C.ink} style={{ flex: 1 }}>{d === NOW ? 'Today' : longDate(dt(d))}</T>
              <T s={12} c={C.muted}>{[xs.filter((i) => i.s.type === 'habit').length, xs.filter((i) => i.s.type !== 'habit').length].map((c, j) => c && `${c} ${j ? 'to-do' : 'habit'}${c > 1 ? 's' : ''}`).filter(Boolean).join(', ')}{cur ? ' left' : ' missed'}</T>
              <T s={12} c={C.muted}>{openL === d ? '▴' : '▾'}</T>
            </View>
            {openL === d && xs.map((i) => (
              <Pressable key={i.key} onPress={() => onItem(i.s, i.g)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: toneOf(i.g, i.s)[1] }} />
                <T s={15} f="m" numberOfLines={1} style={{ flex: 1 }}>{i.s.name}</T>
                <T s={12} c={C.muted}>{i.s.type === 'habit' ? 'Habit' : 'To-do'}</T>
              </Pressable>
            ))}
          </Pressable>
        ))}
      </View>
      </>}
    </ScrollView>
  );
}
// Money and number goals: a keypad sheet instead of the Alert.prompt.
function AmountSheet({ g, onClose, onAdd }) {
  const insets = useSafeAreaInsets();
  const mine = g.log.find((l) => logDay(l) === NOW), rest = g.log.filter((l) => l !== mine); // one number a day: today's is edited, not added to
  const money = g.unit === '$', down = g.target < g.start, last = rest[0]?.n ?? g.start, tone = PALETTE[g.color];
  const [v, setV] = useState(mine ? String(mine.n) : money ? '100' : '');
  const [fresh, setFresh] = useState(true);
  const x = parseFloat(v) || 0;
  const ng = x > 0 ? numberize({ ...g, log: [{ n: x }, ...rest] }) : null;
  const press = (k) => {
    const s = fresh ? '' : v;
    setFresh(false);
    if (k === '⌫') return setV(s.slice(0, -1));
    if ((k === '.' && s.includes('.')) || s.replace('.', '').length >= 6) return;
    setV(s === '0' && k !== '.' ? k : s + k);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.sheet, paddingTop: 22, paddingBottom: insets.bottom + 14, paddingHorizontal: 24 }}>
      <Pressable onPress={onClose} hitSlop={10} style={{ alignSelf: 'flex-start' }}><T s={15} c={C.muted}>Cancel</T></Pressable>
      <T s={17} f="b" style={{ textAlign: 'center', marginTop: 10 }}>{mine ? `Edit today's number for ${g.name}` : money ? `Add money to ${g.name}` : down ? `Log ${g.name}` : `Add to ${g.name}`}</T>
      <T s={48} f="b" c={v ? C.ink : C.muted} style={{ textAlign: 'center', lineHeight: 72, marginTop: 14 }}>{money ? `$${v || '0'}` : `${v || commas(last)} ${g.unit}`}</T>
      {money && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {[25, 50, 100, 250].map((a) => {
            const on = v === String(a);
            return <Pressable key={a} onPress={() => { setV(String(a)); setFresh(true); }} style={{ flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
              backgroundColor: on ? C.ink : '#FFFFFF', borderWidth: 1, borderColor: on ? C.ink : C.line }}><T s={15} f="b" c={on ? '#FFFFFF' : C.ink}>${a}</T></Pressable>;
          })}
        </View>
      )}
      <T s={14} c={C.muted} style={{ textAlign: 'center', marginTop: 16 }}>{!ng ? `Last time: ${fmt(last, g.unit)}` : down ? ng.note : `After this: ${ng.note}`}</T>
      <View style={{ flex: 1 }} />
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', '⌫']].map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row' }}>
          {row.map((k) => <Pressable key={k} onPress={() => press(k)} style={({ pressed }) => ({ flex: 1, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(20,24,34,0.06)' : 'transparent' })}>
            <T s={24} f="m">{k}</T></Pressable>)}
        </View>
      ))}
      <Pressable disabled={!(x > 0)} onPress={() => onAdd(x)} style={{ height: 54, borderRadius: 16, marginTop: 10, backgroundColor: tone[1], opacity: x > 0 ? 1 : 0.4, alignItems: 'center', justifyContent: 'center' }}>
        <T s={16} f="b" c="#FFFFFF">{x > 0 ? `${mine ? 'Update to' : down ? 'Log' : 'Add'} ${fmt(x, g.unit)}` : money ? 'Type an amount' : 'Type your number'}</T>
      </Pressable>
    </View>
  );
}

function MyDay({ view, setView, n, setN, go, ...data }) {
  const pick = (d) => { setN(d); setView('day'); };
  // Which way the last move went: a view switch by its order, a ‹ › step by the date. The new content slides in from that side.
  const last = useRef({ view, n, dir: 0 }).current;
  if (last.view !== view) last.dir = ['day', 'week', 'month'].indexOf(view) < ['day', 'week', 'month'].indexOf(last.view) ? -1 : 1;
  else if (last.n !== n) last.dir = n > last.n ? 1 : -1;
  Object.assign(last, { view, n });
  const dir = last.dir;
  const [lock, setLock] = useState(false); // a row is being dragged
  const sv = useRef(null), sc = useRef({ y: 0, h: 0, ch: 0 }).current; // for the drag's edge auto-scroll
  return (
    <ScrollView ref={sv} scrollEnabled={!lock} contentContainerStyle={{ paddingBottom: DOCK_SPACE }} scrollEventThrottle={16} keyboardShouldPersistTaps="handled"
      onScroll={(e) => { sc.y = e.nativeEvent.contentOffset.y; }} onLayout={(e) => { sc.h = e.nativeEvent.layout.height; }} onContentSizeChange={(w, h) => { sc.ch = h; }}>
      <Header kicker={dt(NOW).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} title="My Day" />
      <Segment view={view} setView={setView} />
      <SlideCtx.Provider value={dir}>
        <Stepper view={view} n={n} setN={setN} />
        <View style={view === 'day' ? { paddingHorizontal: 24 } : null}>
          {view === 'day' ? <Day key={n} n={n} {...data} onLock={setLock} scroller={{ sv, sc }} /> : view === 'week' ? <Week key={n} n={n} {...data} pick={pick} /> : <Month key={n} n={n} {...data} pick={pick} />}
        </View>
      </SlideCtx.Provider>
    </ScrollView>
  );
}

/* ---------- Profile ---------- */
const NO = { text: 'Cancel', style: 'cancel' as const };
// ponytail: no image picker installed (adding one is a native build), so a "photo" is a colour stand-in
function Avatar({ me, size }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: me.color || C.tint, alignItems: 'center', justifyContent: 'center' }}>
      <T s={size * 0.4} f="b" c={me.color ? C.white : C.accent}>{me.name.trim()[0]?.toUpperCase() || '?'}</T>
    </View>
  );
}
const PLabel = ({ children }) => <Over s={12} f="k" style={{ marginHorizontal: 24, marginTop: 22, marginBottom: 8 }}>{children}</Over>;
// Profile D3 (Dec 16): dark page, cover photo top, then how the month is going, then settings. Its own colours, whatever the look.
const DK = { bg: '#16181D', card: '#202329', line: '#2C2F36', ink: '#F2F3F5', muted: '#8A8F9C', btn: '#2A2D34', miss: '#FF7A66', ring: '#5B9BFF' };
function profileStats(goals, loose, checks) {
  const day = (n) => tally(itemsOn(goals, loose, n).map((i) => i.key), checks);
  // ponytail: a streak day = at least 3/4 of that day's plan done. Counts back as far as the loaded window (last month).
  const ok = (n) => { const [a, b] = day(n); return b > 0 && a / b >= 0.75; };
  let streak = 0;
  for (let n = ok(NOW) ? NOW : NOW - 1; n >= MS - 28 && ok(n); n--) streak++;
  let doneDec = 0;
  for (let n = MS; n <= NOW; n++) doneDec += day(n)[0];
  const mon = NOW - wd(NOW);
  const weeks = [21, 14, 7, 0].map((b) => {
    let a = 0, z = 0;
    for (let n = mon - b; n <= Math.min(mon - b + 6, NOW); n++) { const [x, y] = day(n); a += x; z += y; }
    return { label: shortDate(dt(mon - b)), v: z ? a / z : 0 };
  });
  const ranked = goals.map((g) => {
    if (g.kind === 'Number') return { g, v: numberize(g).pct };
    const { h, t } = goalTally(g, checks), z = h[1] + t[1];
    return { g, v: z ? (h[0] + t[0]) / z : 0 };
  }).sort((x, y) => y.v - x.v);
  return { streak, doneDec, weeks, ranked };
}
function PRing({ v, size = 62 }) {
  const c = size / 2, r = c - 5, len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={DK.line} strokeWidth={6} fill="none" />
        {v > 0 && <Circle cx={c} cy={c} r={r} stroke={DK.ring} strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray={`${len * v} ${len}`} rotation={-90} origin={`${c}, ${c}`} />}
      </Svg>
      <T s={14} f="b" c={DK.ink}>{Math.round(v * 100)}%</T>
    </View>
  );
}
function Profile({ me, setMe, onEditMe, toast, goals, loose, checks, acts }) {
  const insets = useSafeAreaInsets();
  const scroller = useRef(null), setY = useRef(0), y = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(null);
  const [d, setD] = useState({}); // picked but not confirmed yet
  const v = { ...me, ...d };
  const S = profileStats(goals, loose, checks);
  const flip = (k) => { springNext('opacity'); setOpen(open === k ? null : k); setD({}); };
  const confirm = () => { springNext('opacity'); setMe(d); setOpen(null); setD({}); };
  const set = (k) => (x) => setD((o) => ({ ...o, [k]: x }));
  const row = [st.pRow, { borderBottomColor: DK.line }];
  const grp = [st.pGroup, { backgroundColor: DK.card, borderColor: DK.line, borderWidth: 1 }];
  const lbl = (x) => <T s={12} f="k" c={DK.muted} style={{ marginHorizontal: 24, marginTop: 26, marginBottom: 10 }}>{x}</T>;
  const head = (k, label, value) => (
    <Pressable onPress={() => flip(k)} style={row}>
      <T s={15} c={DK.ink}>{label}</T><T s={15} f={open === k ? 'b' : 'r'} c={open === k ? DK.ring : DK.muted}>{value}</T>
    </Pressable>
  );
  const clock = (k) => <DateTimePicker mode="time" display="spinner" minuteInterval={15} value={fromAt(v[k])} themeVariant="dark" textColor={DK.ink} onChange={(_e, x) => x && set(k)(toAt(x))} style={{ height: 160 }} />;
  const bar = (
    <View style={{ flexDirection: 'row', gap: 8, paddingTop: 4, paddingBottom: 14 }}>
      <Pressable onPress={() => flip(open)} style={[st.miniBtn, { flex: 1, height: 44, borderColor: DK.line }]}><T s={14} f="b" c={DK.muted}>Cancel</T></Pressable>
      <Pressable onPress={confirm} style={[st.miniBtn, { flex: 2, height: 44, backgroundColor: DK.ring, borderColor: DK.ring }]}><T s={14} f="b" c="#FFFFFF">Confirm</T></Pressable>
    </View>
  );
  const link = (label, onPress, value = '›', color = DK.ink) => <Pressable onPress={onPress} disabled={!onPress} style={row}><T s={15} c={color}>{label}</T><T s={15} c={DK.muted}>{value}</T></Pressable>;
  return (
    <View style={{ flex: 1, marginTop: -insets.top, backgroundColor: DK.bg }}>
    <Animated.ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: DOCK_SPACE }} scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true })}>
      <View style={{ height: 220 + insets.top }}>
        <Image source={backdrop} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 10 10">
          <Defs><LinearGradient id="pfade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={DK.bg} stopOpacity={0.1} /><Stop offset="0.55" stopColor={DK.bg} stopOpacity={0.4} /><Stop offset="1" stopColor={DK.bg} stopOpacity={1} />
          </LinearGradient></Defs>
          <Rect width="10" height="10" fill="url(#pfade)" />
        </Svg>
        <Image source={PW_ICON} style={{ position: 'absolute', top: insets.top + 12, left: 24, width: 28, height: 28, borderRadius: 7 }} />
      </View>
      <Stagger>
      <View style={{ alignItems: 'center', marginTop: -62 }}>
        <View style={{ padding: 4, borderRadius: 52, backgroundColor: DK.bg }}><Avatar me={me} size={92} /></View>
        <T s={22} f="b" c={DK.ink} style={{ marginTop: 10 }}>{me.name}</T>
        <T s={13} c={DK.muted} style={{ marginTop: 2 }}>Planning since {me.since}</T>
      </View>
      <View style={{ flexDirection: 'row', marginHorizontal: 24, marginTop: 20 }}>
        {[[S.streak, 'Day streak'], [goals.length, 'Goals'], [S.doneDec, `Done in ${monName(NOW)}`]].map(([n, l]) => (
          <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2 }}><T s={22} f="b" c={DK.ink}>{n}</T><T s={12} c={DK.muted}>{l}</T></View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 24, marginTop: 18 }}>
        <Pressable onPress={() => scroller.current?.scrollTo({ y: setY.current - insets.top, animated: true })} hitSlop={6} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: DK.btn, alignItems: 'center', justifyContent: 'center' }}>
          <T s={20} c={DK.ink}>⚙︎</T>
        </Pressable>
        <Pressable onPress={onEditMe} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: 23, backgroundColor: DK.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
          <T s={15} f="b" c={DK.bg}>Edit profile</T>
        </Pressable>
      </View>
      {lbl('Your goals this month')}
      <View style={[grp, { paddingVertical: 4 }]}>
        {S.ranked.map(({ g, v: p }, k) => (
          <View key={g.id} style={{ paddingVertical: 11, gap: 8, borderBottomWidth: k < S.ranked.length - 1 ? 1 : 0, borderBottomColor: DK.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T s={15} f="m" c={DK.ink} numberOfLines={1} style={{ flex: 1 }}>{g.name}</T>
              <T s={14} f="b" c={DK.ink}>{Math.round(p * 100)}%</T>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: DK.line, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(p * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: DARK_INK[g.color] }} />
            </View>
          </View>
        ))}
        {!S.ranked.length && <T s={14} c={DK.muted} style={{ paddingVertical: 12 }}>No goals yet. Add one in Plans.</T>}
      </View>
      {lbl('Last 4 weeks · plan done')}
      <View style={[grp, { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16 }]}>
        {S.weeks.map((w, k) => <View key={w.label} style={{ alignItems: 'center', gap: 8 }}><PRing v={w.v} /><T s={12} c={k === 3 ? DK.ink : DK.muted}>{k === 3 ? 'This week' : w.label}</T></View>)}
      </View>
      </Stagger>
      <View onLayout={(e) => { setY.current = e.nativeEvent.layout.y; }}>
      {lbl('Notifications')}
      <View style={grp}>
        <View style={[row, { alignItems: 'center', gap: 12, paddingVertical: 12 }]}>
          <View style={{ flex: 1, gap: 2 }}><T s={15} c={DK.ink}>Reminders</T><T s={12} c={DK.muted}>One nudge as a to-do or habit begins. Nothing else.</T></View>
          <Switch value={me.notify} onValueChange={acts.notify} trackColor={{ true: DK.ring }} />
        </View>
        {head('quietStart', 'Quiet from', v.quietStart)}
        {open === 'quietStart' && <>{clock('quietStart')}{bar}</>}
        {head('quietEnd', 'Quiet until', v.quietEnd)}
        {open === 'quietEnd' && <>{clock('quietEnd')}{bar}</>}
      </View>
      <T s={12} c={DK.muted} style={{ marginHorizontal: 24, marginTop: 8, lineHeight: 17 }}>No reminders between these times.</T>
      {lbl('Account')}
      <View style={grp}>
        {link('Email', null, me.email)}
        {link('Restore purchases', acts.restore)}
        {link('Manage subscription', acts.manage)}
      </View>
      {lbl('Help and legal')}
      <View style={grp}>
        {link('Send feedback', () => Alert.prompt('Send feedback', 'Something broken, confusing or missing. It goes straight to the person who makes this.', [NO, { text: 'Send it', onPress: (x) => {
          const t = String(x || '').trim();
          if (t) acts.feedback(t); else toast({ title: 'Write something first', sub: 'Nothing was sent' });
        } }]))}
        {link('Terms of use', () => Linking.openURL(TERMS_URL))}
        {link('Privacy policy', () => Linking.openURL(PRIVACY_URL))}
      </View>
      {lbl('Your data')}
      <View style={grp}>
        {link('Delete my data', () => Alert.alert('Delete all your data?', "Your goals, projects, habits, to-dos and notes are erased. Your account stays. This can't be undone.", [NO, { text: 'Delete my data', style: 'destructive', onPress: acts.deleteData }]), '', DK.miss)}
        {link('Delete account', () => Alert.alert('Delete your account?', "Your account and everything in it are gone for good. This can't be undone.", [NO, { text: 'Delete account', style: 'destructive', onPress: acts.deleteAccount }]), '', DK.miss)}
      </View>
      <Pressable onPress={() => Alert.alert('Sign out?', 'Your plans stay saved to your account.', [NO, { text: 'Sign out', onPress: acts.signOut }])} style={{ alignItems: 'center', marginTop: 26 }}>
        <T s={15} f="b" c={DK.ink}>Sign out</T>
      </Pressable>
      </View>
    </Animated.ScrollView>
    {/* status bar backing: fades in once the cover photo scrolls away */}
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top, backgroundColor: DK.bg, opacity: y.interpolate({ inputRange: [120, 200], outputRange: [0, 1], extrapolate: 'clamp' }) }} />
    </View>
  );
}
function ProfileSheet({ me, onClose, onSave }) {
  const [m, setM] = useState(me);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.sheet }]}>
      <View style={[st.flowTop, { paddingTop: 22, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.edge }]}>
        <Pressable onPress={onClose} hitSlop={10}><T s={15} c={C.muted}>Cancel</T></Pressable>
        <T s={15} f="b">Edit profile</T>
        <Pressable onPress={() => onSave({ ...m, name: m.name.trim() || me.name })} hitSlop={10}><T s={15} f="b" c={C.accent}>Save</T></Pressable>
      </View>
      <View style={{ alignItems: 'center', marginTop: 32 }}><Avatar me={m} size={104} /></View>
      <View style={{ paddingHorizontal: 24 }}>
        <Lbl>Name</Lbl>
        <TextInput value={m.name} onChangeText={(v) => setM((x) => ({ ...x, name: v }))} style={[st.field, { marginTop: 0 }]} />
        <Lbl>Colour</Lbl>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {FROST_INK.map((c) => (
            <Pressable key={c} onPress={() => setM((x) => ({ ...x, color: c }))} hitSlop={4}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: 3, borderColor: m.color === c ? C.ink : 'transparent' }} />
          ))}
        </View>
      </View>
    </View>
  );
}

/* ---------- Nav ---------- */
const ICONS = {
  notes: <Path d="M5 5h14M5 10h14M5 15h9" />,
  my: <><Circle cx={12} cy={12} r={7} /><Path d="M12 8v4l3 2" /></>,
  rhythm: <Path d="M3 12h3l3-7 4 14 3-7h5" />,
  profile: <><Circle cx={12} cy={9} r={4} /><Path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5" /></>,
  goals: <Path d="M6 21V4M6 4h11l-2.5 4 2.5 4H6" />,
};
const LABEL = { notes: 'Notes', my: 'My Day', rhythm: 'Rhythm', profile: 'Profile', goals: 'Plans' };

/* ---------- Dock: floating glass, a drop that springs between tabs, drag your thumb along it ---------- */
const DOCK_H = 64; // full pill, radius 32
const DOCK_IN = 5; // 1pt outline + exactly 4pt gap to the drop, every side
const DROP_R = (DOCK_H - DOCK_IN * 2) / 2; // 27: also a full pill, so the two outlines run parallel
const DOCK_SPACE = DOCK_H + 64; // scroll room under the last row

const TAB_TONE = { my: 0, goals: 1, notes: 2, rhythm: 3, profile: 4 }; // goal palette: blue, orange, violet, green, teal
const tabTone = (k) => PALETTE[TAB_TONE[k]][1]; // read at render, so it follows the look
// On cream the same hue in its deeper light-look shade, in both looks, so white text and icons read.
const VIVID = { my: '#2F7BF6', goals: '#FF7A1A', notes: '#8A5CF6', rhythm: '#12B76A', profile: '#0FB5C9' }; // saturated tab hues for the cream dock and switch
const creamTone = (k) => VIVID[k];
const CREAM = '#F5F3EE';
const WIDE = 2.4; // active tab is this many idle slots wide
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

function Dock({ tabs, tab, setTab }) {
  const insets = useSafeAreaInsets();
  const idx = tabs.indexOf(tab);
  const [w, setW] = useState(0);
  const n = w / (tabs.length - 1 + WIDE); // idle slot; the active one is WIDE times that
  const wd = n * WIDE;
  // pL / pR: the pill's two edges in tab units, sprung apart for the stretch; widths follow their middle
  const pL = useRef(new Animated.Value(idx)).current;
  const pR = useRef(new Animated.Value(idx)).current;
  const pos = useRef(Animated.divide(Animated.add(pL, pR), 2)).current;
  const hops = useRef(tabs.map(() => new Animated.Value(0))).current;
  const [hover, setHover] = useState(null);
  const shown = hover ?? idx;
  const g = useRef({ prev: idx }).current; // gesture scratch: rowX, startX, dragging, over, prev
  const row = useRef(null);

  const hop = (i) => Animated.sequence([
    Animated.timing(hops[i], { toValue: 1, duration: 110, useNativeDriver: true }),
    Animated.spring(hops[i], { toValue: 0, stiffness: 260, damping: 7, useNativeDriver: true }),
  ]).start();
  const springTo = (i, from) => { stretch(pL, pR, i, i, i >= from); hop(i); };
  useEffect(() => { if (g.prev !== idx) { springTo(idx, g.prev); g.prev = idx; } }, [idx]);

  // Built once: a responder rebuilt on each render (the hover label re-renders) drops the gesture mid-drag.
  const live = useRef({}).current;
  Object.assign(live, { idx, n, wd, tabs, setTab, springTo });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => { g.startX = e.nativeEvent.pageX - (g.rowX ?? 0); g.dragging = false; g.over = live.idx; },
    onPanResponderMove: (_e, s) => {
      if (!live.n) return;
      if (!g.dragging && Math.abs(s.dx) < 6) return;
      g.dragging = true;
      const at = Math.min(Math.max((g.startX + s.dx - live.wd / 2) / live.n, 0), live.tabs.length - 1);
      pL.setValue(at); pR.setValue(at);
      const over = Math.round(at);
      if (over !== g.over) { g.over = over; setHover(over); }
    },
    onPanResponderRelease: () => {
      if (!live.n) return;
      const x = g.startX, a = live.idx;
      // tap: which tab sits under the finger, with the active one wide
      const tapped = x < a * live.n ? Math.floor(x / live.n) : x < a * live.n + live.wd ? a : a + 1 + Math.floor((x - a * live.n - live.wd) / live.n);
      const i = g.dragging ? g.over : Math.min(live.tabs.length - 1, Math.max(0, tapped));
      setHover(null);
      if (i !== live.idx) live.setTab(live.tabs[i]); // the effect springs the pill there
      else live.springTo(i, i);
    },
    onPanResponderTerminate: () => { setHover(null); live.springTo(live.idx, live.idx); },
  })).current;

  const at = tabs.map((_, i) => i);
  const Glass = LIQUID_GLASS ? GlassView : BlurView;
  const glassProps = LIQUID_GLASS ? { glassEffectStyle: 'regular', colorScheme: 'light' } : { intensity: 40, tint: 'light' };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom - 4, 14) }}>
      <View style={{ height: DOCK_H, borderRadius: DOCK_H / 2, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }}>
        {/* cream glass: real Liquid Glass underneath, a cream wash on top so the photo still shows through */}
        <Glass {...glassProps} style={[StyleSheet.absoluteFill, { borderRadius: DOCK_H / 2, overflow: 'hidden' }]}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: rgba('#FFFDF8', 0.8), borderRadius: DOCK_H / 2, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)' }]} />
        </Glass>
        <View ref={row} {...pan.panHandlers}
          onLayout={(e) => { setW(e.nativeEvent.layout.width); row.current?.measureInWindow((x) => { g.rowX = x; }); }}
          style={{ position: 'absolute', top: DOCK_IN - 1, bottom: DOCK_IN - 1, left: DOCK_IN - 1, right: DOCK_IN - 1, flexDirection: 'row' }}>
          {n > 0 && (
            <Animated.View pointerEvents="none" style={{
              position: 'absolute', top: 0, bottom: 0, borderRadius: DROP_R,
              left: pL.interpolate({ inputRange: at, outputRange: at.map((i) => i * n) }),
              width: Animated.subtract(pR.interpolate({ inputRange: at, outputRange: at.map((i) => i * n + wd) }), pL.interpolate({ inputRange: at, outputRange: at.map((i) => i * n) })),
              // the pill paints through each tab's colour as it travels
              backgroundColor: pos.interpolate({ inputRange: at, outputRange: tabs.map((k) => creamTone(k)), extrapolate: 'clamp' }),
            }} />
          )}
          {tabs.map((k, i) => {
            const on = i === shown;
            const y = hops[i].interpolate({ inputRange: [0, 1], outputRange: [0, -4] });
            const sc = hops[i].interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
            const width = n ? pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [n, wd, n], extrapolate: 'clamp' }) : 0;
            return (
              <Animated.View key={k} accessibilityRole="tab" accessibilityState={{ selected: i === idx }} accessibilityLabel={LABEL[k]}
                style={{ width, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, overflow: 'hidden' }}>
                <Animated.View style={{ transform: [{ translateY: y }, { scale: sc }] }}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={on ? '#FFFFFF' : creamTone(k)} strokeWidth={2.1}>{ICONS[k]}</Svg>
                </Animated.View>
                {on && <T s={14} f="b" c="#FFFFFF" numberOfLines={1}>{LABEL[k]}</T>}
              </Animated.View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// One habit or to-do, opened from My Day. Goal steps keep the goal's colour; the rest pick their own.
// Focus: the block you're in, a countdown, its subtasks. Mark done checks it off.
function FocusSheet({ item, next, done, onDone, onSubs, onClose, onGoal }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const TOTAL = 90 * 60; // ponytail: the mock's 3:00 to 4:30 block, like the NOW card
  const [left, setLeft] = useState(42 * 60); // ponytail: the mock's "42 min left", not real clock math
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(id);
  }, [paused]);
  const subs = item.s.subs || [];
  const tone = toneOf(item.g, item.s);
  const R = 104, S = 2 * R + 16, L = 2 * Math.PI * R; // the ring empties as the block runs out
  const fr = LOOK.frost, soft = fr ? 'rgba(255,255,255,0.82)' : '#C9D9FB';
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: fr ? undefined : C.accent }]}>
      {fr && <>{/* the mountain, lined up with the screen behind, so it reads as see-through */}
        <Image source={backdrop} resizeMode="cover" style={{ position: 'absolute', left: 0, right: 0, top: -(insets.top + 10), height }} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,8,10,0.30)' }]} />
      </>}
      <View style={{ flex: 1, paddingTop: 26, paddingHorizontal: 24, paddingBottom: 48 }}>
        <StatusBar barStyle="light-content" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Over s={12} f="b" c={soft} style={{ letterSpacing: 1 }}>FOCUS · 3:00 TO 4:30</Over>
          <Pressable onPress={onClose} hitSlop={12}><Over s={15} f="b" c="#FFFFFF">Stop</Over></Pressable>
        </View>
        <Over s={28} f="b" c="#FFFFFF" style={{ marginTop: 16, lineHeight: 40 }}>{item.s.name}</Over>
        {!!item.g && <Pressable onPress={() => onGoal(item.g, item.s.id)} hitSlop={8} style={{ alignSelf: 'flex-start' }}><Over s={13} f="b" c={soft} style={{ marginTop: 4 }}>↳ {item.g.name} ›</Over></Pressable>}
        <View style={{ width: S, height: S, alignSelf: 'center', marginTop: 26, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={S} height={S} style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}>
            <Circle cx={S / 2} cy={S / 2} r={R} fill={C.sheet} />
            <Circle cx={S / 2} cy={S / 2} r={R} fill="none" stroke={fr ? 'rgba(255,255,255,0.45)' : rgba(C.accent, 0.16)} strokeWidth={12} />
            <Circle cx={S / 2} cy={S / 2} r={R} fill="none" stroke={C.accent} strokeWidth={12} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - left / TOTAL)} />
          </Svg>
          <T s={52} f="b" c={C.ink} numberOfLines={1} adjustsFontSizeToFit style={{ width: S - 56, textAlign: 'center', lineHeight: 62, fontVariant: ['tabular-nums'] }}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</T>
          <T s={12} c={C.muted}>{paused ? 'Paused' : 'left in this block'}</T>
        </View>
        {subs.length > 0 && (
          <View style={{ marginTop: 26, backgroundColor: C.sheet, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14 }}>
            {subs.map((x) => (
              <Pressable key={x.id} onPress={() => onSubs(item, subs.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
                <Box done={x.done} tone={tone[1]} size={16} />
                <T s={14} c={x.done ? C.muted : C.ink} style={x.done && { textDecorationLine: 'line-through' }}>{x.name}</T>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ flex: 1 }} />
        <Over s={13} c={soft} style={{ textAlign: 'center', marginBottom: 12 }}>{next ? `Next: ${next.s.name} at ${next.t}` : 'Nothing else today'}</Over>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={() => setPaused(!paused)} style={[st.focusAct, { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.8)' }]}><T s={15} f="b" c="#FFFFFF">{paused ? 'Resume' : 'Pause'}</T></Pressable>
          <Pressable onPress={onDone} style={[st.focusAct, { backgroundColor: fr ? C.accent : '#FFFFFF' }]}><T s={15} f="b" c={fr ? '#FFFFFF' : C.accent}>{done ? 'Close' : 'Mark done'}</T></Pressable>
        </View>
      </View>
    </View>
  );
}

// One month of a habit: filled = kept, red = missed, pale = still to come. Past days tap to fix.
function HabitMonth({ s, checks, toggle, tone }) {
  const [kept, all] = tally(SINCE().filter((d) => occurs(s, d)).map((d) => `${d}|${s.id}`), checks);
  return (
    <View style={[st.sched, { gap: 6 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
        <T s={15} f="b">{monName(NOW, 'long')}</T>
        <T s={13} f="b" c={tone[1]}>{all ? `${kept} of ${all} kept so far` : 'Starts soon'}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 5 }}>{DAYS.map((d, i) => <T key={i} s={11} c={C.muted} style={{ flex: 1, textAlign: 'center' }}>{d}</T>)}</View>
      {Array.from({ length: Math.ceil((ME - (MS - wd(MS)) + 1) / 7) }, (_, r) => MS - wd(MS) + r * 7).map((w) => (
        <View key={w} style={{ flexDirection: 'row', gap: 5 }}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const d = w + i, real = d >= MS && d <= ME, on = real && occurs(s, d), past = d <= NOW, k = `${d}|${s.id}`;
            const done = on && past && isDone(checks, k), missed = on && d < NOW && !done; // today is not missed yet
            return (
              <Pressable key={i} disabled={!on || !past} onPress={() => toggle(k)}
                style={{ flex: 1, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: !real ? 'transparent' : done ? tone[1] : missed ? MISS + '30' : on ? tone[0] : C.empty, borderWidth: d === NOW ? 1.5 : 0, borderColor: C.ink }}>
                {real && <T s={10} f="b" c={done ? '#fff' : missed ? MISS : C.muted}>{dt(d).getDate()}</T>}
              </Pressable>
            );
          })}
        </View>
      ))}
      <T s={12} c={C.muted} style={{ marginTop: 2 }}>Tap a past day to fix it.</T>
    </View>
  );
}

function ItemSheet({ item, checks, toggle, onClose, onSave, onRemove, onGoal }) {
  const { g, n, isNew } = item;
  const [s, setS] = useState(item.s);
  const [scope, setScope] = useState('all');
  const repeats = !isNew && n != null && item.s.type === 'habit' && !item.s.only;
  const today = repeats && scope === 'today';
  const [lock, setLock] = useState(false);
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(!!isNew); // summary first: the schedule opens on tap
  const subs = s.subs || [], tone = toneOf(g, s)[1];
  const host = useHostScroll();
  const addSub = (t = draft) => { const name = t.trim(); if (!name) return; springNext(); setS((v) => ({ ...v, subs: [...(v.subs || []), { id: `sub-${Date.now()}`, name, done: false }] })); setDraft(''); };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.sheet }]}>
      <View style={[st.flowTop, { paddingTop: 22, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.edge }]}>
        <Pressable onPress={onClose} hitSlop={10}><T s={15} c={C.muted}>Cancel</T></Pressable>
        <T s={15} f="b">{isNew ? (s.type === 'habit' ? 'New habit' : 'New to-do') : 'Edit'}</T>
        <Pressable onPress={() => onSave(s, today)} hitSlop={10}><T s={15} f="b" c={C.accent}>Save</T></Pressable>
      </View>
      <ScrollCtx.Provider value={host.ctx}>
      <ScrollView {...host.props} scrollEnabled={!lock} contentContainerStyle={{ padding: 24, paddingTop: 28, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        {!isNew && <T s={28} f="b" numberOfLines={2}>{s.name || 'Untitled'}</T>}
        {g ? (
          <Pressable onPress={() => onGoal(g)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: isNew ? 0 : 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: toneOf(g)[1] }} />
            <T s={14} f="b" c={toneOf(g)[1]} numberOfLines={1} style={{ flexShrink: 1 }}>{g.name}</T>
            <T s={14} f="b" c={C.accent}>· Edit {isProject(g) ? 'project' : 'goal'} ›</T>
          </Pressable>
        ) : <T s={13} c={C.muted} style={{ marginTop: isNew ? 0 : 6 }}>Not part of a goal</T>}
        <Lbl>Notes</Lbl>
        <TextInput value={s.note || ''} onChangeText={(v) => setS((x) => ({ ...x, note: v }))} multiline placeholder="What is it? Anything to remember?" placeholderTextColor={C.muted}
          style={{ backgroundColor: C.white, borderRadius: 16, borderWidth: 1, borderColor: C.edge, padding: 14, paddingTop: 12, minHeight: 72, fontSize: 15, color: C.ink, textAlignVertical: 'top' }} />
        {!isNew && item.s.type === 'habit' && (
          <>
            <Lbl>History</Lbl>
            <HabitMonth s={item.s} checks={checks} toggle={toggle} tone={toneOf(g, item.s)} />
          </>
        )}
        {!isNew && <Lbl>Schedule</Lbl>}
        {repeats && open && (
          <>
            <Lbl>Change</Lbl>
            <Chips opts={[['today', n === NOW ? 'Just today' : `Just ${longDate(dt(n))}`], ['all', 'Every time']]} val={scope} set={setScope} />
          </>
        )}
        <View style={{ marginTop: 12 }}>
          <SchedRow s={s} open={open} toggle={() => { springNext(); setOpen(!open); }} upd={(x) => setS((v) => ({ ...v, ...x }))} today={today} num={g?.kind === 'Number'} />
        </View>
        {!open && <T s={12} c={C.muted} style={{ marginTop: 8 }}>Tap to change the name, days, time or length.</T>}
        {(s.type === 'todo' || subs.length > 0) && !today && (
          <>
            <Lbl>Subtasks</Lbl>
            <View style={[st.sched, { paddingVertical: 2 }]}>
              <SubList subs={subs} tone={tone} onChange={(v) => setS((x) => ({ ...x, subs: v }))} onLock={setLock} x pad={0} h={44} fs={15} size={16} line />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 44 }}>
                <T s={18} f="b" c={C.accent} style={{ width: 16, textAlign: 'center' }}>+</T>
                <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={(e) => addSub(e.nativeEvent.text)} blurOnSubmit={false} returnKeyType="done" placeholder="Add subtask"
                  placeholderTextColor={C.accent} style={{ flex: 1, fontWeight: '500', fontSize: 15, color: C.ink, padding: 0 }} />
                {!!draft.trim() && (
                  <Pressable onPress={() => addSub()} hitSlop={8} style={[st.miniBtn, { backgroundColor: C.accent, borderColor: C.accent }]}><T s={13} f="b" c={C.on}>Add</T></Pressable>
                )}
              </View>
            </View>
          </>
        )}
        {!g && s.type === 'habit' && (
          <>
            <Lbl>Ends</Lbl>
            <Chips opts={[['none', 'No end'], [ME, `End of ${monName(NOW)}`], [ME + new Date(dt(ME + 1).getFullYear(), dt(ME + 1).getMonth() + 1, 0).getDate(), `End of ${monName(ME + 1)}`], [NOW + 30, 'In 30 days'], [NOW + 90, 'In 90 days']]} val={s.until ?? 'none'} set={(v) => setS((x) => ({ ...x, until: v === 'none' ? undefined : v }))} />
            <T s={12} c={C.muted} style={{ marginTop: 8 }}>{s.until ? `Last day ${longDate(dt(s.until))}. You can keep it going then.` : 'Keeps going every week until you stop it.'}</T>
          </>
        )}
        {!g && (
          <>
            <Lbl>Colour</Lbl>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {[SAND, ...PALETTE].map((c, i) => {
                const on = i ? s.color === i - 1 : s.color == null;
                return <Pressable key={i} onPress={() => setS((v) => ({ ...v, color: i ? i - 1 : undefined }))} hitSlop={4}
                  style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c[1], borderWidth: on ? 3 : 0, borderColor: C.ink }} />;
              })}
            </View>
            <T s={12} c={C.muted} style={{ marginTop: 8 }}>Sand is the default for things outside a goal.</T>
          </>
        )}
        {!isNew && (!g || s.type === 'todo') && <Pressable onPress={onRemove} style={{ marginTop: 28, alignItems: 'center' }}><T s={14} f="m" c={MISS}>{item.s.type === 'todo' ? 'Delete to-do' : 'Remove'}</T></Pressable>}
      </ScrollView>
      </ScrollCtx.Provider>
    </View>
  );
}

/* ---------- Onboarding + paywall (Dec 16): the old onboarding's motion (word reveals, pops, colour glow, tap ripple, looping demos), in Frost ---------- */
// Spec: docs/superpowers/specs/2026-12-16-washi-onboarding-design.md.
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const OB_SW = Dimensions.get('window').width - 40;
const OB_BLUE = '#2F7BF6', OB_INK = '#15171D', OB_MUTED = '#5F6472';
const OB_LIFT = 40; // buttons sit this far above the home bar
// The native driver can't take `easing`, so an eased segment is baked into 10 linear steps (from spike-onboard-flow).
const obK = (t, pts, easing) => {
  if (easing && typeof pts[0][1] === 'number') {
    const out = [pts[0]];
    for (let j = 1; j < pts.length; j++) {
      const [x0, y0] = pts[j - 1], [x1, y1] = pts[j];
      for (let n = 1; n <= 10; n++) out.push([x0 + ((x1 - x0) * n) / 10, y0 + (y1 - y0) * easing(n / 10)]);
    }
    pts = out.filter((p, j) => !j || p[0] > out[j - 1][0]);
  }
  return t.interpolate({ inputRange: pts.map((p) => p[0]), outputRange: pts.map((p) => p[1]), extrapolate: 'clamp' });
};
const obFade = (t) => obK(t, [[0, 0], [0.04, 1], [0.92, 1], [0.99, 0]]);
const OB_BACK = Easing.out(Easing.back(1.5));
function useObLoop(ms, native = true) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: native }));
    a.start();
    return () => a.stop();
  }, []);
  return t;
}
function ObPop({ delay = 0, from = 16, style, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, damping: 14, stiffness: 160 }).start(); }, []);
  return (
    <Animated.View style={[style, { opacity: obK(v, [[0, 0], [1, 1]]), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}
// Each word fades up in turn, so the tail is still soft while the head is sharp.
function ObReveal({ text, style, delay = 0, center = false, gap = 9 }) {
  const lines = text.split('\n').map((l) => l.split(' '));
  const vals = useRef(lines.flat().map(() => new Animated.Value(0))).current;
  useEffect(() => { Animated.stagger(75, vals.map((v) => Animated.timing(v, { toValue: 1, duration: 560, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }))).start(); }, []);
  let n = 0;
  return (
    <View>
      {lines.map((words, li) => (
        <View key={li} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: center ? 'center' : 'flex-start' }}>
          {words.map((w, wi) => {
            const v = vals[n++];
            return <Animated.Text key={wi} style={[style, { marginRight: wi < words.length - 1 ? gap : 0, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }]}>{w}</Animated.Text>;
          })}
        </View>
      ))}
    </View>
  );
}
// Pill button that squishes on press and throws a ripple from the finger.
function ObCta({ label, sub = null, shine = false, onPress, bg = OB_BLUE, fg = '#FFFFFF', disabled = false, style = undefined as any }) {
  const r = useRef(new Animated.Value(0)).current, press = useRef(new Animated.Value(0)).current;
  const [pt, setPt] = useState({ x: 0, y: 0 });
  return (
    <Pressable disabled={disabled} onPress={onPress}
      onPressIn={(e) => {
        setPt({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
        r.setValue(0);
        Animated.timing(r, { toValue: 1, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        Animated.spring(press, { toValue: 1, useNativeDriver: true, speed: 40 }).start();
      }}
      onPressOut={() => Animated.spring(press, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 12 }).start()}>
      <Animated.View style={[ob.cta, { backgroundColor: bg, opacity: disabled ? 0.45 : 1, transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }] }, style]}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: pt.x - 20, top: pt.y - 20, width: 40, height: 40, borderRadius: 20, backgroundColor: fg,
          opacity: obK(r, [[0, 0], [0.08, 0.22], [1, 0]]), transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.2, 10] }) }] }} />
        {shine && <PwShine />}
        <Text style={[ob.ctaText, { color: fg }]}>{label}</Text>
        {sub && <Text style={{ color: fg, fontSize: 12.5, fontWeight: '500', opacity: 0.85, marginTop: 1 }}>{sub}</Text>}
      </Animated.View>
    </Pressable>
  );
}
// Soft colour glow rising from the bottom edge, breathing slowly.
function ObGlow({ color }) {
  const o = useRef(new Animated.Value(0)).current;
  const breathe = useObLoop(5000);
  useEffect(() => { Animated.timing(o, { toValue: 1, duration: 900, useNativeDriver: true }).start(); }, []);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(o, obK(breathe, [[0, 0.7], [0.5, 1], [1, 0.7]])) }]}>
      <Svg width="100%" height="100%">
        <Defs><RadialGradient id="obglow" cx="50%" cy="100%" rx="85%" ry="42%"><Stop offset="0" stopColor={color} stopOpacity="0.55" /><Stop offset="1" stopColor={color} stopOpacity="0" /></RadialGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#obglow)" />
      </Svg>
    </Animated.View>
  );
}
function ObBurst({ color, size = 60 }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 }}>
      {Array.from({ length: 10 }).map((_, j) => {
        const a = (j / 10) * Math.PI * 2;
        return <Animated.View key={j} style={{ position: 'absolute', left: -4, top: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: j % 2 ? color : '#FFFFFF', opacity: obK(v, [[0, 1], [0.7, 1], [1, 0]]),
          transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * size] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * size] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }] }} />;
      })}
    </View>
  );
}
function ObPulse({ color, radius = 20 }) {
  const t = useObLoop(1400);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 2, borderColor: color, opacity: obK(t, [[0, 0.8], [1, 0]]), transform: [{ scale: obK(t, [[0, 1], [1, 1.18]]) }] }]} />;
}
function ObDot({ on }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 8 }).start(); }, [on]);
  return <Animated.View style={{ height: 6, borderRadius: 3, marginHorizontal: 3, width: v.interpolate({ inputRange: [0, 1], outputRange: [6, 22] }), backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: ['rgba(255,255,255,0.4)', '#FFFFFF'] }) }} />;
}
function ObSegs({ n, at }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { v.setValue(0); Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [at]);
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 5, paddingHorizontal: 10 }}>
      {Array.from({ length: n }).map((_, j) => (
        <View key={j} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
          {j < at && <View style={ob.segFill} />}
          {j === at && <Animated.View style={[ob.segFill, { transformOrigin: 'left', transform: [{ scaleX: v }] }]} />}
        </View>
      ))}
    </View>
  );
}
function ObEnter({ dir, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 20, stiffness: 170 }).start(); }, []);
  return <Animated.View style={{ flex: 1, opacity: obK(v, [[0, 0], [1, 1]]), transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dir * 40, 0] }) }] }}>{children}</Animated.View>;
}
const ObTag = ({ label, color }) => <View style={[ob.tag, { backgroundColor: rgba(color, 0.14) }]}><Text style={[ob.tagText, { color }]}>{label}</Text></View>;

// ---------- the explainer demos: the old loops, now with washi rows, goal colours and white cards ----------
const OB_CHIPS = [
  { t: 'Workout · 7:20', c: 3, st: { left: 0, top: 14 }, r: '-8deg' },
  { t: 'Read 20 min', c: 2, st: { right: 0, top: 50 }, r: '7deg' },
  { t: 'Call mom', c: 7, st: { left: 6, top: 286 }, r: '5deg' },
  { t: 'Save $1,000', c: 6, st: { right: 2, top: 300 }, r: '-6deg' },
];
const ObChip = ({ t, c, style }) => (
  <View style={[ob.chip, style]}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: FROST_INK[c] }} /><Text style={ob.chipText}>{t}</Text></View>
);
function ObIntroDemo({ small = false }) {
  const blocks = [{ w: 196, c: FROST_INK[0] }, { w: 170, c: FROST_INK[1] }, { w: 138, c: '#FFFFFF' }]; // drop order: bottom first
  const vs = useRef(blocks.map(() => new Animated.Value(0))).current;
  const fl = useObLoop(4200);
  useEffect(() => { Animated.stagger(220, vs.map((v) => Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 11, stiffness: 140 }))).start(); }, []);
  return (
    <View style={[ob.stage, small && { height: 210 }]}>
      {!small && OB_CHIPS.map((ch, j) => (
        <ObPop key={j} delay={900 + j * 130} style={[{ position: 'absolute' }, ch.st]}>
          <Animated.View style={{ transform: [{ rotate: ch.r }, { translateY: obK(fl, [[0, 0], [0.5, j % 2 ? 6 : -6], [1, 0]]) }] }}><ObChip t={ch.t} c={ch.c} /></Animated.View>
        </ObPop>
      ))}
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: small ? 30 : 104, alignItems: 'center', transform: [{ translateY: obK(fl, [[0, 0], [0.5, -6], [1, 0]]) }] }}>
        {[2, 1, 0].map((j) => (
          <Animated.View key={j} style={{ width: blocks[j].w, height: 48, borderRadius: 14, marginTop: 7, backgroundColor: blocks[j].c, shadowColor: '#0B1020', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
            opacity: obK(vs[j], [[0, 0], [0.2, 1]]), transform: [{ translateY: vs[j].interpolate({ inputRange: [0, 1], outputRange: [-420, 0] }) }] }} />
        ))}
      </Animated.View>
    </View>
  );
}
// My Day: rows fly in from all sides and land in place, then two get checked (box pops, colour wash, strike).
const OB_ROWS = [
  { t: '7:00', n: 'Morning journal', g: 'Feel rested', c: 2, dx: 150, dy: -160, rot: 12 },
  { t: '7:20', n: 'Workout', g: 'Get stronger', c: 3, dx: -170, dy: -60, rot: -10 },
  { t: '12:00', n: 'Call mom', g: null, c: 7, todo: true, dx: 160, dy: 30, rot: 8 },
  { t: '6:00', n: 'Walk 30 min', g: 'Lose 10 lb', c: 4, dx: -150, dy: 120, rot: -8 },
  { t: '9:30', n: 'Read 20 min', g: 'Feel rested', c: 2, dx: 120, dy: 180, rot: 10 },
];
function ObMyDayDemo() {
  const t = useObLoop(7000);
  return (
    <Animated.View style={[ob.stage, { opacity: obFade(t) }]}>
      <View style={[ob.frost, { position: 'absolute', left: 30, right: 30, top: 10, height: 300, transform: [{ rotate: '-4deg' }], opacity: 0.6 }]} />
      <View style={[ob.card, { position: 'absolute', left: 14, right: 14, top: 24, padding: 16 }]}>
        <View style={ob.cardHead}>
          <Text style={ob.k}>TODAY · TUE 8</Text>
          <View>
            <Animated.Text style={[ob.status, { color: OB_MUTED, opacity: obK(t, [[0.7, 1], [0.74, 0]]) }]}>Planning…</Animated.Text>
            <Animated.Text style={[ob.status, ob.statusAbs, { color: FROST_INK[3], opacity: obK(t, [[0.72, 0], [0.76, 1]]) }]}>2 of 5 done</Animated.Text>
          </View>
        </View>
        {OB_ROWS.map((r, j) => {
          const a = 0.06 + j * 0.09, b = a + 0.14, ck = 0.62 + j * 0.06, tone = FROST_INK[r.c];
          return (
            <View key={j} style={{ flexDirection: 'row', alignItems: 'center', height: 50 }}>
              <Animated.Text style={[ob.time, { opacity: obK(t, [[a, 0.3], [b, 1]]) }]}>{r.t}</Animated.Text>
              <Animated.View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', opacity: obK(t, [[a - 0.02, 0], [a, 1]]),
                transform: [{ translateX: obK(t, [[a, r.dx], [b, 0]], OB_BACK) }, { translateY: obK(t, [[a, r.dy], [b, 0]], OB_BACK) }, { rotate: obK(t, [[a, `${r.rot}deg`], [b, '0deg']]) }, { scale: obK(t, [[a, 1.12], [b, 1], [b + 0.03, 1.05], [b + 0.06, 1]]) }] }}>
                {j < 2 && <Animated.View style={{ position: 'absolute', left: -6, right: 0, top: 4, bottom: 4, borderRadius: 10, backgroundColor: rgba(tone, 0.16), transformOrigin: 'left', transform: [{ scaleX: obK(t, [[ck, 0], [ck + 0.08, 1]], Easing.out(Easing.cubic)) }], opacity: obK(t, [[ck + 0.08, 1], [ck + 0.16, 0]]) }} />}
                <View style={{ width: 20, height: 20, borderRadius: r.todo ? 5 : 10, borderWidth: 2, borderColor: tone, marginRight: 12, alignItems: 'center', justifyContent: 'center' }}>
                  {j < 2 && <Animated.View style={{ position: 'absolute', left: -2, top: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: tone, alignItems: 'center', justifyContent: 'center', transform: [{ scale: obK(t, [[ck, 0], [ck + 0.04, 1.25], [ck + 0.07, 1]]) }] }}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>✓</Text></Animated.View>}
                </View>
                <View>
                  <View>
                    <Text style={ob.rowName}>{r.n}</Text>
                    {j < 2 && <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 10, height: 1.5, backgroundColor: OB_INK, transformOrigin: 'left', transform: [{ scaleX: obK(t, [[ck + 0.03, 0], [ck + 0.08, 1]]) }] }} />}
                  </View>
                  <Text style={[ob.rowGoal, { color: r.g ? tone : OB_MUTED }]}>{r.g ? `↳ ${r.g}` : 'Not part of a goal'}</Text>
                </View>
              </Animated.View>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}
// Plans: a goal card holds its habits and to-dos; ticking them fills the ring and the bar, the next one heads to My Day.
function ObPlansDemo() {
  const t = useObLoop(7000, false); // JS-driven so the count can follow it
  const ticks = [0.18, 0.32, 0.46];
  const [done, setDone] = useState(1);
  useEffect(() => { const id = t.addListener(({ value }) => setDone(1 + ticks.filter((a) => value > a).length)); return () => t.removeListener(id); }, []);
  const tone = FROST_INK[4];
  const steps = [['Sign up for the race', 'To-do', -1], ['Run, easy 3 km', 'Habit · Tue, Thu, Sat', ticks[0]], ['Buy running shoes', 'To-do', ticks[1]], ['Long run', 'Habit · Sundays', ticks[2]], ['Pick race-day gear', 'To-do', 2]];
  const fill = obK(t, [[0, 0.2], [ticks[0], 0.2], [ticks[0] + 0.05, 0.4], [ticks[1], 0.4], [ticks[1] + 0.05, 0.6], [ticks[2], 0.6], [ticks[2] + 0.05, 0.8]], Easing.out(Easing.cubic));
  const R = 20, CIRC = 2 * Math.PI * R;
  return (
    <Animated.View style={[ob.stage, { opacity: obFade(t) }]}>
      <View style={[ob.card, { position: 'absolute', left: 14, right: 14, top: 6, padding: 16 }]}>
        <View style={ob.cardHead}>
          <ObTag label="Project" color={tone} />
          <Text style={[ob.status, { color: tone }]}>{done} of 5 done</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: OB_INK, letterSpacing: -0.3 }}>Run a half marathon</Text>
            <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 2 }]}>By Mar 28</Text>
          </View>
          <Svg width={50} height={50} style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={25} cy={25} r={R} stroke={rgba(tone, 0.16)} strokeWidth={7} fill="none" />
            <AnimatedCircle cx={25} cy={25} r={R} stroke={tone} strokeWidth={7} strokeLinecap="round" fill="none" strokeDasharray={`${CIRC}`} strokeDashoffset={fill.interpolate({ inputRange: [0, 1], outputRange: [CIRC, 0] })} />
          </Svg>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: rgba(tone, 0.14), marginTop: 12, overflow: 'hidden' }}>
          <Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: tone, transformOrigin: 'left', transform: [{ scaleX: fill }] }} />
        </View>
        <View style={{ marginTop: 10 }}>
          {steps.map(([label, kind, at], j) => {
            const on = at < 0 ? 1 : obK(t, [[at, 0], [at + 0.04, 1]], OB_BACK);
            return (
              <Animated.View key={j} style={{ flexDirection: 'row', alignItems: 'center', height: 38, gap: 12, opacity: at < 0 ? 0.5 : obK(t, [[at + 0.04, 1], [at + 0.08, 0.5]]) }}>
                <View style={{ width: 20, height: 20, borderRadius: kind === 'To-do' ? 5 : 10, borderWidth: 2, borderColor: tone, alignItems: 'center', justifyContent: 'center' }}>
                  <Animated.View style={{ position: 'absolute', left: -2, top: -2, width: 20, height: 20, borderRadius: kind === 'To-do' ? 5 : 10, backgroundColor: tone, alignItems: 'center', justifyContent: 'center', transform: [{ scale: on }] }}><Text style={{ fontSize: 11, color: '#fff', fontWeight: '800' }}>✓</Text></Animated.View>
                </View>
                <View><Text style={[ob.rowName, { fontSize: 14 }]}>{label}</Text><Text style={[ob.rowGoal, { color: OB_MUTED }]}>{kind}</Text></View>
                {j === 4 && (
                  <Animated.View style={{ marginLeft: 'auto', paddingHorizontal: 10, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: rgba(OB_BLUE, 0.12), opacity: obK(t, [[0.6, 0], [0.63, 1]]), transform: [{ scale: obK(t, [[0.6, 0.4], [0.66, 1]], OB_BACK) }] }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: OB_BLUE }}>→ My Day</Text>
                  </Animated.View>
                )}
              </Animated.View>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}
// Rhythm: one card per goal. The amount counts up, the bar fills, weekly bars rise, "On track" pops.
function ObRhythmDemo() {
  const t = useObLoop(6500, false);
  const [amt, setAmt] = useState(170);
  useEffect(() => { const id = t.addListener(({ value }) => setAmt(Math.round(170 + 250 * Math.min(1, Math.max(0, (value - 0.12) / 0.3))))); return () => t.removeListener(id); }, []);
  const gold = FROST_INK[6], green = FROST_INK[3];
  const weeks = [0.35, 0.55, 0.45, 0.8];
  return (
    <Animated.View style={[ob.stage, { opacity: obFade(t) }]}>
      <View style={[ob.frost, { position: 'absolute', left: 34, right: 34, top: 2, height: 300, transform: [{ rotate: '3deg' }], opacity: 0.6 }]} />
      <View style={[ob.card, { position: 'absolute', left: 14, right: 14, top: 16, padding: 18 }]}>
        <View style={ob.cardHead}>
          <Text style={ob.k}>ARE YOU ON TRACK?</Text>
          <Animated.View style={{ opacity: obK(t, [[0.5, 0], [0.53, 1]]), transform: [{ scale: obK(t, [[0.5, 0.4], [0.56, 1]], OB_BACK) }] }}><ObTag label="On track" color={green} /></Animated.View>
        </View>
        <Text style={{ fontSize: 16, fontWeight: '700', color: OB_INK, marginTop: 12 }}>Save $1,000 for Japan</Text>
        <Text style={{ fontSize: 40, fontWeight: '800', color: OB_INK, letterSpacing: -1, marginTop: 2 }}>${amt}<Text style={{ fontSize: 16, fontWeight: '600', color: OB_MUTED }}>  of $1,000</Text></Text>
        <View style={{ height: 12, borderRadius: 6, backgroundColor: rgba(gold, 0.16), marginTop: 10, overflow: 'hidden' }}>
          <Animated.View style={{ height: 12, borderRadius: 6, backgroundColor: gold, transformOrigin: 'left', transform: [{ scaleX: obK(t, [[0.12, 0.17], [0.42, 0.42]], Easing.out(Easing.cubic)) }] }} />
        </View>
        <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 8, fontSize: 13 }]}>${1000 - amt} to go · by Mar 1</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 74, marginTop: 14 }}>
          {weeks.map((w, j) => (
            <View key={j} style={{ flex: 1, alignItems: 'center' }}>
              <Animated.View style={{ width: '100%', height: 60 * w, borderRadius: 8, backgroundColor: j === 3 ? gold : rgba(gold, 0.35), transformOrigin: 'bottom', transform: [{ scaleY: obK(t, [[0.2 + j * 0.06, 0.05], [0.3 + j * 0.06, 1]], OB_BACK) }] }} />
              <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 4 }]}>{['Nov 16', 'Nov 23', 'Nov 30', 'Dec 7'][j]}</Text>
            </View>
          ))}
        </View>
        <Animated.Text style={[ob.rowName, { fontSize: 13, color: OB_INK, marginTop: 12, opacity: obK(t, [[0.6, 0], [0.64, 1]]) }]}>About $60 a week gets you there.</Animated.Text>
      </View>
    </Animated.View>
  );
}
// Notes: words type into a bubble, it pops into an orb, the orb sorts them into a to-do, a habit and a note.
const OB_PHRASE = 'pay rent, call the dentist, start running again, gift ideas for Sam';
function ObNotesDemo() {
  const t = useObLoop(8000, false);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    const id = t.addListener(({ value }) => {
      const n = Math.round(Math.min(1, Math.max(0, (value - 0.06) / 0.28)) * OB_PHRASE.length);
      setTyped(OB_PHRASE.slice(0, n) + (Math.floor(value * 24) % 2 ? '|' : ' '));
    });
    return () => t.removeListener(id);
  }, []);
  const SH = 340, cw = (OB_SW - 24) / 3, CY = 190, OX = OB_SW / 2, OY = 76;
  const cards = [{ tag: 'TO-DO', c: 0, title: 'Pay rent', to: '→ My Day' }, { tag: 'HABIT', c: 3, title: 'Go for a run', to: '→ Plans' }, { tag: 'NOTE', c: 2, title: 'Gift ideas for Sam', to: '→ Notes' }];
  const cx = (j) => j * (cw + 12) + cw / 2;
  return (
    <Animated.View style={[ob.stage, { opacity: obFade(t) }]}>
      <Svg style={StyleSheet.absoluteFill} width={OB_SW} height={SH}>
        {cards.map((cd, j) => (
          <AnimatedPath key={j} d={`M ${OX} ${OY + 34} C ${OX} ${OY + 80}, ${cx(j)} ${CY - 50}, ${cx(j)} ${CY}`} stroke="rgba(255,255,255,0.9)" strokeWidth={2} fill="none"
            strokeDasharray="220" strokeDashoffset={obK(t, [[0.55 + j * 0.03, 220], [0.66 + j * 0.03, 0]])} />
        ))}
      </Svg>
      <Animated.View style={[ob.card, { position: 'absolute', left: 0, right: 0, top: 10, minHeight: 120, padding: 16, opacity: obK(t, [[0.43, 1], [0.47, 0]]), transform: [{ scale: obK(t, [[0.36, 1], [0.41, 1.06], [0.46, 0.2]]) }] }]}>
        <Text style={ob.k}>BRAIN DUMP</Text>
        <Text style={{ fontSize: 17, lineHeight: 24, fontWeight: '500', color: OB_INK, marginTop: 8 }}>{typed}</Text>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: OX - 40, top: OY - 40, width: 80, height: 80, borderRadius: 40, borderWidth: 2, borderColor: '#FFFFFF', opacity: obK(t, [[0.44, 0], [0.45, 0.8], [0.56, 0]]), transform: [{ scale: obK(t, [[0.44, 0.2], [0.56, 2.6]]) }] }} />
      <Animated.View style={{ position: 'absolute', left: OX - 36, top: OY - 36, width: 72, height: 72, transform: [{ scale: obK(t, [[0.45, 0], [0.52, 1.12], [0.56, 1], [0.62, 1.08], [0.68, 1], [0.74, 1.08], [0.8, 1]]) }] }}>
        <Svg width={72} height={72}>
          <Defs><RadialGradient id="oborb" cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor="#E4D9FF" /><Stop offset="0.5" stopColor={FROST_INK[2]} /><Stop offset="1" stopColor={OB_BLUE} /></RadialGradient></Defs>
          <Circle cx={36} cy={36} r={34} fill="url(#oborb)" />
        </Svg>
      </Animated.View>
      <Animated.Text style={[ob.orbLabel, { top: OY - 9, left: OX + 46, opacity: obK(t, [[0.5, 0], [0.53, 1], [0.63, 1], [0.66, 0]]) }]}>Sorting…</Animated.Text>
      <Animated.Text style={[ob.orbLabel, { top: OY - 9, left: OX + 46, opacity: obK(t, [[0.66, 0], [0.69, 1]]) }]}>Sorted ✓</Animated.Text>
      {cards.map((cd, j) => {
        const a = 0.57 + j * 0.05, tone = FROST_INK[cd.c];
        return (
          <Animated.View key={j} style={[ob.card, { position: 'absolute', left: j * (cw + 12), top: CY, width: cw, padding: 12, borderRadius: 18, opacity: obK(t, [[a, 0], [a + 0.02, 1]]),
            transform: [{ translateX: obK(t, [[a, OX - cx(j)], [a + 0.1, 0]], OB_BACK) }, { translateY: obK(t, [[a, OY - CY - 55], [a + 0.1, 0]], OB_BACK) }, { scale: obK(t, [[a, 0.2], [a + 0.1, 1]], OB_BACK) }, { rotate: obK(t, [[a, '0deg'], [a + 0.1, `${(j - 1) * 4}deg`]]) }] }]}>
            <ObTag label={cd.tag} color={tone} />
            <Text style={[ob.rowName, { fontSize: 14, marginTop: 8 }]}>{cd.title}</Text>
            <Animated.Text style={[ob.rowGoal, { color: tone, marginTop: 4, opacity: obK(t, [[0.78, 0], [0.82, 1]]) }]}>{cd.to}</Animated.Text>
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

// ---------- what people can pick ----------
const OB_GOALS = () => [
  // goals: kept up, or a number to reach
  { mode: 'goal', name: 'Feel rested', kind: 'Keep up', color: 2, often: 7, hint: 'Phone off at 10:30 · Read 20 min', steps: [hb('ob-phone', 'Phone off in bed', ALL, '10:30 pm', '15m'), hb('ob-read', 'Read 20 min', ALL, '9:30 pm'), td(NOW + 2, 'Order blackout curtains', '7:00 pm', '15m')] },
  { mode: 'goal', name: 'Get stronger', kind: 'Keep up', color: 3, often: 4, hint: 'Workout 4x a week · Walk 30 min', steps: [hb('ob-work', 'Workout', D7(0, 1, 3, 5), '7:20 am', '45m'), hb('ob-walk', 'Walk 30 min', D7(1, 3), '6:00 pm'), td(NOW + 1, 'Pick a gym plan', '8:00 pm', '15m')] },
  { mode: 'goal', name: 'Save $1,000', kind: 'Number', color: 6, start: 0, target: 1000, unit: '$', log: [], by: dt(NOW + 83), hint: 'Move $100 on Fridays · Cancel a subscription', steps: [hb('ob-save', 'Move $100 to savings', D7(4), '6:00 pm', '15m'), td(NOW + 0, 'Cancel unused subscriptions', '8:00 pm', '15m')] },
  { mode: 'goal', name: 'Read more', kind: 'Keep up', color: 4, often: 7, hint: 'Read 10 pages at 9 pm · Pick the next book', steps: [hb('ob-pages', 'Read 10 pages', ALL, '9:00 pm', '15m'), td(NOW + 0, 'Pick the next book', '12:30 pm', '15m')] },
  // projects: a finish line
  { mode: 'project', name: 'Run a half marathon', tile: 'Half marathon', kind: 'Finish', color: 4, by: dt(NOW + 100), hint: 'Easy runs 3x a week · Sign up for the race', steps: [hb('ob-run', 'Run, easy 3 km', D7(1, 3, 5), '6:00 pm'), hb('ob-long', 'Long run', D7(6), '9:00 am', '1h'), td(NOW + 0, 'Sign up for the race', '8:30 pm', '15m'), td(NOW + 1, 'Buy running shoes', '6:00 pm')] },
  { mode: 'project', name: 'Launch my side project', tile: 'Side project', kind: 'Finish', color: 0, by: dt(NOW + 23), hint: 'Work on it 3x a week · Ship it', steps: [td(NOW + 0, 'Write the plan', '2:00 pm', '1h'), hb('ob-build', 'Work on it', D7(1, 3, 5), '8:00 pm', '1h'), td(NOW + 4, 'Show it to a friend', '11:00 am'), td(NOW + 7, 'Ship it', '10:00 am')] },
  { mode: 'project', name: 'Plan a trip', kind: 'Finish', color: 1, by: dt(NOW + 52), hint: 'Book flights · $50 a week to the trip fund', steps: [td(NOW + 1, 'Book flights', '8:00 pm'), td(NOW + 3, 'Pick a hotel', '8:00 pm'), hb('ob-trip', 'Put $50 in the trip fund', D7(4), '6:00 pm', '15m'), td(NOW + 5, 'Make a packing list', '11:00 am', '15m')] },
  { mode: 'project', name: 'Redo my room', kind: 'Finish', color: 5, by: dt(NOW + 19), hint: 'Pick a colour · Tidy 10 min a day', steps: [td(NOW + 0, 'Pick a paint colour', '7:00 pm', '15m'), hb('ob-tidy', 'Tidy 10 min', ALL, '8:30 pm', '15m'), td(NOW + 4, 'Buy paint', '11:00 am', '1h'), td(NOW + 5, 'Paint the walls', '10:00 am', '1h')] },
];
// Your own goal: kind and starter steps guessed from the name, like New goal does.
function obOwn(name, used, mode) {
  const gs = guess(name);
  if (mode === 'project') gs.kind = 'Finish';
  else if (gs.kind === 'Finish') gs.kind = 'Keep up';
  const steps = (IDEAS[gs.ideas] || []).map((s) => ({ ...s, id: `own-${s.id}`, ...(s.type === 'todo' ? { date: s.days.some(Boolean) ? Math.max(NOW, WK + s.days.indexOf(1)) : undefined } : {}) }));
  const color = [5, 0, 4, 1, 3, 2, 6].find((c) => !used.includes(c)) ?? 5;
  return { name, mode, kind: gs.kind, color, own: true, hint: steps.length ? steps.slice(0, 2).map((s) => s.name).join(' · ') : 'Add its habits and to-dos in Plans', steps,
    ...(gs.kind === 'Number' ? { start: 0, target: +gs.target || 100, unit: gs.unit, log: [] } : gs.kind === 'Keep up' ? { often: 7 } : {}) };
}
// ponytail: keyword sort, same spirit as the old spike's. The real app sorts with AI.
const OB_DUMP = 'pay rent friday, run 3 times a week, call the dentist, read before bed, gift ideas for Sam';
const OB_WD = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const obDays = () => ({ today: NOW, tomorrow: NOW + 1, ...Object.fromEntries(OB_WD.map((d, i) => [d, NOW + ((i - fwd(NOW) + 7) % 7)])) });
const OB_MATCH = [[/\brun|walk|gym|workout|lift|stretch|swim/, 'Get stronger'], [/sleep|\bbed\b|rest|nap/, 'Feel rested'], [/read|book/, 'Read more'], [/sav(e|ing)|money|budget/, 'Save $1,000'], [/launch|ship|website|project/, 'Launch my side project'], [/race|marathon|\brun|shoes/, 'Run a half marathon'], [/trip|flight|hotel|pack|passport/, 'Plan a trip'], [/room|paint|tidy|clean/, 'Redo my room']];
const OB_TIMES = { 2: D7(1, 3), 3: D7(1, 3, 5), 4: D7(0, 1, 3, 5), 5: D7(0, 1, 2, 3, 4) };
function obSort(text, goals) {
  const OB_DAYS = obDays();
  return text.split(/,|\n|\band\b/i).map((x) => x.trim()).filter(Boolean).slice(0, 8).map((raw, i) => {
    const low = raw.toLowerCase();
    const dayW = Object.keys(OB_DAYS).find((d) => new RegExp(`\\b${d}\\b`).test(low));
    const times = low.match(/\b(\d|two|three|four|five) times a week\b/);
    const type = /\bideas?\b|\blist\b|someday|thoughts/.test(low) ? 'note' : times || /every ?day|daily|each (day|morning|night)|before bed|\brun\b|running|walk|meditat|journal|stretch|\bread\b/.test(low) ? 'habit' : 'todo';
    let name = raw.replace(/\b(\d|two|three|four|five) times a week\b|\bevery ?day\b|\bdaily\b|\bagain\b/gi, '');
    if (dayW && type !== 'note') name = name.replace(new RegExp(`\\s*\\b(on )?${dayW}\\b`, 'i'), '');
    name = name.replace(/\s+/g, ' ').trim();
    name = name.charAt(0).toUpperCase() + name.slice(1);
    const g = type !== 'note' ? goals.find((x) => OB_MATCH.some(([re, n]) => n === x.name && re.test(low)) || (x.own && low.includes(x.name.toLowerCase().split(' ')[0]))) : null;
    const n = times ? ({ two: 2, three: 3, four: 4, five: 5 }[times[1]] || +times[1]) : 7;
    const step = type === 'habit' ? hb(`dump-${i}`, name, OB_TIMES[n] || ALL, /bed|read/.test(low) ? '9:30 pm' : /run|walk|gym|workout/.test(low) ? '6:00 pm' : '7:00 pm', '30m')
      : type === 'todo' ? { ...td(OB_DAYS[dayW] ?? NOW, name), when: 'Anytime' } : null;
    const dest = type === 'note' ? 'Notes' : g ? g.name : type === 'todo' ? `My Day, ${dayW && OB_DAYS[dayW] !== NOW ? longDate(dt(OB_DAYS[dayW])) : 'today'}` : `My Day, ${summary(step).split(', at')[0]}`;
    return { i, type, name, raw, g: g?.name ?? null, step, dest };
  });
}
const OB_TYPE = { todo: ['TO-DO', 0], habit: ['HABIT', 3], note: ['NOTE', 2] };

const OB_PAGES = ['intro', 'myday', 'plans', 'rhythm', 'notes', 'signin', 'goals', 'steps', 'dump', 'unfold', 'paywall'];
const OB_EXPLAIN = {
  intro: { eyebrow: 'TSUMIKI', title: 'Plan your day.\nClear your head.', sub: 'Set a goal or start a project. Break it into habits and to-dos. Tsumiki stacks them into your day.', Demo: ObIntroDemo, glow: 0 },
  myday: { eyebrow: 'MY DAY', title: 'Your day,\nin blocks', sub: 'Habits and to-dos land on today in their goal colour. Tick them off as you go.', Demo: ObMyDayDemo, glow: 0 },
  plans: { eyebrow: 'PLANS', title: 'Goals and\nprojects', sub: 'A goal you keep up, like sleeping better. A project you finish, like a half marathon. Both hold habits and to-dos.', Demo: ObPlansDemo, glow: 4 },
  rhythm: { eyebrow: 'RHYTHM', title: "See if you're\non track", sub: 'Every goal gets a card: how far along it is and the pace that gets you there.', Demo: ObRhythmDemo, glow: 3 },
  notes: { eyebrow: 'NOTES', title: 'Empty your head', sub: 'Type or say everything. Tsumiki sorts it into to-dos, habits and notes.', Demo: ObNotesDemo, glow: 2 },
};
const OB_EXPLAIN_KEYS = Object.keys(OB_EXPLAIN);
const OB_BUILD = ['goals', 'steps', 'dump', 'unfold'];
const OB_GLOW = { signin: OB_BLUE, goals: FROST_INK[1], steps: FROST_INK[3], dump: FROST_INK[2], unfold: FROST_INK[0], paywall: OB_BLUE };

// ---------- paywall: the real Paywall's layout (components/Paywall.tsx), redrawn in Frost and animated like the intro ----------
// Same pieces in the same places: three tilted cards up top, TSUMIKI PRO, what Pro adds, one bar of plans, one button.
// The cards show the plan just built (today's rows, the to-dos, the goal or project) instead of a stranger's day.
const PW_W = Dimensions.get('window').width, PW_K = PW_W / 390;
const PW_ICON = require('../../assets/icon.png');
const PW_PLANS = [
  { id: 'monthly', name: 'Monthly', price: '$3.99', sub: 'per month', per: 'a month', trial: 3 },
  { id: 'annual', name: 'Yearly', price: '$29.99', sub: '$2.50 a month', per: 'a year', trial: 3, tag: '-37%' },
  { id: 'lifetime', name: 'Lifetime', price: '$99.99', sub: 'pay once' },
];
const PW_FEATS = ['Unlimited brain dumps', 'Project management', 'Goal management', 'Day-to-day management'];
// A card drops in from above like the intro's blocks, settles at its tilt, then floats.
function PwCard({ delay, rot, bob, style, children }) {
  const v = useRef(new Animated.Value(0)).current;
  const fl = useObLoop(4200);
  useEffect(() => { Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, damping: 11, stiffness: 120 }).start(); }, []);
  return (
    <Animated.View style={[pw.card, style, { opacity: obK(v, [[0, 0], [0.2, 1]]), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-380, 0] }) },
      { translateY: obK(fl, [[0, 0], [0.5, bob], [1, 0]]) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${parseFloat(rot) * -2.5}deg`, rot] }) }] }]}>
      {children}
    </Animated.View>
  );
}
function PwDrop({ delay, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, delay, useNativeDriver: true, damping: 12, stiffness: 150 }).start(); }, []);
  return <Animated.View style={{ opacity: obK(v, [[0, 0], [0.3, 1]]), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-26, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }}>{children}</Animated.View>;
}
// A Pro feature slides in and its tick draws itself.
function PwFeat({ t, c, delay }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, delay, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, []);
  return (
    <Animated.View style={[pw.feat, { opacity: obK(v, [[0, 0], [0.4, 1]]), transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] }]}>
      <View style={[pw.tick, { backgroundColor: rgba(c, 0.14) }]}>
        <Svg width={18} height={18} viewBox="0 0 20 20">
          <AnimatedPath d="M4 10.5l4 4 8-9" fill="none" stroke={c} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="18"
            strokeDashoffset={v.interpolate({ inputRange: [0.35, 1], outputRange: [18, 0], extrapolate: 'clamp' })} />
        </Svg>
      </View>
      <Text style={pw.featText}>{t}</Text>
    </Animated.View>
  );
}
// A light band sweeps across the button every few seconds.
function PwShine() {
  const t = useObLoop(2800);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -20, bottom: -20, width: 56, backgroundColor: 'rgba(255,255,255,0.28)', transform: [{ translateX: obK(t, [[0, -120], [0.45, PW_W], [1, PW_W]]) }, { rotate: '18deg' }] }} />;
}

// plans come from the store (components/Paywall.tsx): { name, price, sub, per, trial, tag, terms }. No onClose = hard, no way out but Restore or Delete account.
function ObPaywall(props) {
  const { plan, plans = PW_PLANS, pick0 = 1, busy = false, error = null, onBuy, onRestore = () => {}, onClose = null, onDelete = null } = props;
  const insets = useSafeAreaInsets();
  const [pick, setPick] = useState(Math.min(pick0, plans.length - 1));
  const [barW, setBarW] = useState(0);
  const slide = useRef(new Animated.Value(Math.min(pick0, plans.length - 1))).current;
  const badge = useRef(new Animated.Value(0)).current;
  const [burst, setBurst] = useState(false);
  const [tick, setTick] = useState(false);
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(badge, { toValue: 1, delay: 1000, useNativeDriver: true, damping: 8, stiffness: 180 }).start();
    Animated.timing(ring, { toValue: 1, delay: 700, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    const a = setTimeout(() => setBurst(true), 1050), b = setTimeout(() => setTick(true), 1500);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const choose = (j) => { setPick(j); Animated.spring(slide, { toValue: j, useNativeDriver: true, damping: 16, stiffness: 190 }).start(); };
  const p = plans[pick] ?? plans[0];
  const nP = plans.length, segW = barW ? (barW - 10 - 4 * (nP - 1)) / nP : 0;

  // What the cards show: today's rows, the to-dos, the goal or project. Sample rows if nothing was set up.
  const goals = plan?.goals || [], g = goals[0];
  const today = plan ? itemsOn(goals, plan.loose, NOW).slice(0, 4) : [];
  const rows = today.length
    ? today.map((x) => ({ t: x.s.when === 'Anytime' ? 'Any' : x.t, n: x.s.name, c: toneOf(x.g, x.s)[1], g: x.g?.name, r: x.s.type === 'habit' }))
    : [{ t: '7:00', n: 'Morning journal', c: FROST_INK[2], g: 'Feel rested', r: true }, { t: '9:00', n: 'Long run', c: FROST_INK[4], g: 'Run a half marathon', r: true }, { t: '10:00', n: 'Dentist', c: FROST_INK[7] }, { t: '12:30', n: 'Book flights', c: FROST_INK[1], g: 'Plan a trip' }];
  const todoList = [...goals.flatMap((x) => x.steps.filter((s) => s.type === 'todo').map((s) => ({ n: s.name, c: toneOf(x)[1] }))), ...(plan?.loose || []).filter((s) => s.type === 'todo').map((s) => ({ n: s.name, c: FROST_INK[7] }))];
  const todos = todoList.length ? todoList.slice(0, 3) : [{ n: 'Email landlord', c: FROST_INK[7] }, { n: 'Book flights', c: FROST_INK[1] }, { n: 'Buy running shoes', c: FROST_INK[4] }];
  const tone = g ? toneOf(g)[1] : FROST_INK[0];
  const isProject = g?.kind === 'Finish';
  const steps = g ? g.steps.length : 4;

  return (
    <View style={{ flex: 1 }}>
      {/* Photo stays clear at the top, frosts to white under the plans so dark ink reads. */}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
        <Defs>
          <LinearGradient id="pwFrost" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#F4F6FA" stopOpacity="0" />
            <Stop offset="0.34" stopColor="#F4F6FA" stopOpacity="0.08" />
            <Stop offset="0.5" stopColor="#F4F6FA" stopOpacity="0.7" />
            <Stop offset="0.66" stopColor="#F4F6FA" stopOpacity="0.93" />
            <Stop offset="1" stopColor="#F4F6FA" stopOpacity="0.98" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#pwFrost)" />
      </Svg>
      <ObGlow color={OB_BLUE} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom - 18, 12), paddingTop: insets.top + 218 }} showsVerticalScrollIndicator={false}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top + 230 }}>
          <PwCard delay={0} rot="-10deg" bob={-5} style={{ left: -14 * PW_K, top: insets.top + 26, width: 138 * PW_K, gap: 8, paddingLeft: 22 * PW_K }}>
            <Text style={pw.cardTitle}>To-dos</Text>
            {todos.map((x, j) => (
              <View key={j} style={pw.todoRow}>
                <Box done={j === 0 && tick} tone={x.c} size={13} />
                <Text style={[pw.small, j === 0 && tick && { color: '#9AA0AC', textDecorationLine: 'line-through' }]} numberOfLines={1}>{x.n}</Text>
              </View>
            ))}
          </PwCard>
          <PwCard delay={160} rot="9deg" bob={6} style={{ left: 266 * PW_K, top: insets.top + 40, width: 122 * PW_K, alignItems: 'flex-start' }}>
            <Text style={[pw.tagPill, { color: tone, backgroundColor: rgba(tone, 0.12) }]}>{g ? (isProject ? 'Project' : 'Goal') : 'Project'}</Text>
            <View style={{ width: 58, height: 58, marginTop: 10, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={58} height={58} style={StyleSheet.absoluteFill}>
                <Circle cx={29} cy={29} r={24} stroke={rgba(tone, 0.16)} strokeWidth={7} fill="none" />
                <AnimatedCircle cx={29} cy={29} r={24} stroke={tone} strokeWidth={7} fill="none" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 24}`} strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [2 * Math.PI * 24, 0] })} rotation={-90} origin="29, 29" />
              </Svg>
              <Text style={[pw.ringNum, { color: tone }]}>{steps}</Text>
            </View>
            <Text style={pw.cardName} numberOfLines={2}>{g ? g.name : 'Run a half marathon'}</Text>
            <Text style={pw.cardMeta}>{steps} steps ready</Text>
          </PwCard>
          <PwCard delay={320} rot="-3deg" bob={-4} style={{ left: 92 * PW_K, top: insets.top - 4, width: 204 * PW_K, paddingHorizontal: 12, paddingBottom: 6 }}>
            <Text style={pw.kicker}>{dt(NOW).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase()}</Text>
            <Text style={pw.dayTitle}>My Day</Text>
            {rows.map((r, j) => (
              <PwDrop key={j} delay={760 + j * 130}>
                <View style={[pw.dayRow, j > 0 && pw.dayLine]}>
                  <Text style={pw.time}>{r.t}</Text>
                  <Box done={false} tone={r.g ? r.c : '#9AA0AC'} round={r.r} size={13} />
                  <View style={{ flex: 1 }}>
                    <Text style={pw.dayName} numberOfLines={1}>{r.n}</Text>
                    <Text style={[pw.dayGoal, { color: r.g ? r.c : '#9AA0AC' }]} numberOfLines={1}>{r.g ? `↳ ${r.g}` : 'On its own'}</Text>
                  </View>
                </View>
              </PwDrop>
            ))}
          </PwCard>
        </View>

        <ObPop delay={520} from={24}>
          <View style={pw.word}>
            <Image source={PW_ICON} style={pw.icon} />
            <Text style={[display(58, 54), pw.onPhoto]}>TSUMIKI</Text>
            <Animated.View style={{ opacity: obK(badge, [[0, 0], [0.3, 1]]), transform: [{ scale: badge.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { rotate: badge.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) }] }}>
              <Text style={[display(27), pw.onPhoto, pw.proBadge]}>PRO</Text>
              {burst && <ObBurst color={OB_BLUE} size={46} />}
            </Animated.View>
          </View>
        </ObPop>
        <ObPop delay={760}><Text style={pw.sub}>Your whole day, with no limits.</Text></ObPop>

        <View style={pw.feats}>
          {PW_FEATS.map((t, j) => <PwFeat key={t} t={t} c={FROST_INK[[0, 1, 2, 3, 4][j]]} delay={950 + j * 110} />)}
        </View>
        <View style={pw.gap} />

        <ObPop delay={1500} from={20}>
          <BlurView intensity={30} tint="light" style={pw.plans} onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
            {segW > 0 && <Animated.View style={[pw.segOn, { width: segW, transform: [{ translateX: slide.interpolate({ inputRange: [0, Math.max(1, nP - 1)], outputRange: [0, Math.max(1, nP - 1) * (segW + 4)] }) }] }]} />}
            {plans.map((x, j) => (
              <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ selected: pick === j }} accessibilityLabel={`${x.name}, ${x.price}, ${x.sub}`} onPress={() => choose(j)} style={pw.seg}>
                <View style={pw.segHead}>
                  <Text style={[pw.segName, pick === j && { color: OB_INK }]}>{x.name}</Text>
                  {x.tag && <Text style={pw.tag}>{x.tag}</Text>}
                </View>
                <Text style={[pw.segPrice, pick === j && { color: OB_INK }]} numberOfLines={1} adjustsFontSizeToFit>{x.price}</Text>
                <Text style={pw.segSub} numberOfLines={1}>{x.sub}</Text>
              </Pressable>
            ))}
          </BlurView>
        </ObPop>
        <View style={pw.gap} />
        <ObPop delay={1700} from={30}>
          <View>
            <ObPulse color={OB_BLUE} radius={28} />
            <ObCta label={busy ? 'One moment…' : p.trial ? 'Start my free trial' : 'Subscribe'} sub={!busy && p.trial ? `Includes a ${p.trial}-day free trial` : null} shine disabled={busy} onPress={() => onBuy?.(pick)} style={{ marginTop: 4 }} />
          </View>
          <Text style={pw.terms}>{p.terms ?? (p.trial ? `Start ${p.trial} days free, then ${p.price} ${p.per}. Auto-renews. Cancel any time in Settings. Payment is taken by Apple.` : 'One payment, Pro for good. Payment is taken by Apple.')}</Text>
          {!!error && <Text style={pw.error} accessibilityLiveRegion="polite">{error}</Text>}
          <View style={pw.legal}>
            <Pressable hitSlop={8} onPress={() => Linking.openURL(TERMS_URL)}><Text style={pw.faint}>Terms of Use</Text></Pressable>
            <Text style={pw.faint}>·</Text>
            <Pressable hitSlop={8} onPress={() => Linking.openURL(PRIVACY_URL)}><Text style={pw.faint}>Privacy Policy</Text></Pressable>
            {onDelete && <><Text style={pw.faint}>·</Text><Pressable hitSlop={8} disabled={busy} onPress={onDelete}><Text style={pw.faint}>Delete my account</Text></Pressable></>}
          </View>
        </ObPop>
      </ScrollView>


      <View style={[pw.top, { top: insets.top + 8 }]}>
        {onClose ? <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} disabled={busy} hitSlop={8}><View style={[pw.chip, { width: 34, paddingHorizontal: 0, alignItems: 'center' }]}><Text style={pw.chipText}>✕</Text></View></Pressable> : <View />}
        <Pressable accessibilityRole="button" onPress={onRestore} disabled={busy} hitSlop={8}><View style={pw.chip}><Text style={pw.chipText}>Restore</Text></View></Pressable>
      </View>
    </View>
  );
}
const pw = StyleSheet.create({
  card: { position: 'absolute', borderRadius: 18, padding: 12, backgroundColor: '#FFFFFF', shadowColor: '#0B1020', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 14 } },
  cardTitle: { fontSize: 14, fontWeight: '800', color: OB_INK, letterSpacing: -0.2 },
  tagPill: { fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  ringNum: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  cardName: { fontSize: 12, fontWeight: '800', color: OB_INK, marginTop: 8 },
  cardMeta: { fontSize: 9.5, fontWeight: '600', color: '#8A90A0', marginTop: 2 },
  dayTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.6, color: OB_INK, marginTop: 1, marginBottom: 2 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5 },
  dayLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E3E6EC' },
  dayName: { fontSize: 11.5, fontWeight: '600', color: OB_INK },
  dayGoal: { fontSize: 9, fontWeight: '600', marginTop: 1 },
  kicker: { fontSize: 8.5, fontWeight: '800', letterSpacing: 1.2, color: '#8A90A0' },
  small: { fontSize: 11, fontWeight: '500', color: OB_INK },
  time: { fontSize: 9.5, width: 30, color: '#8A90A0', fontVariant: ['tabular-nums'] },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  word: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  icon: { width: 40, height: 40, borderRadius: 10 },
  onPhoto: { color: '#FFFFFF', ...ON_PHOTO },
  proBadge: { letterSpacing: 0.5, borderWidth: 2.5, borderColor: '#FFFFFF', borderRadius: 9, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 2 },
  sub: { fontSize: 19, fontWeight: '800', letterSpacing: -0.2, color: '#FFFFFF', textAlign: 'center', marginTop: 8, marginBottom: 14, ...ON_PHOTO },
  feats: { gap: 8, paddingHorizontal: 4 },
  feat: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tick: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  featText: { flex: 1, fontSize: 16, fontWeight: '600', color: OB_INK },
  gap: { flex: 1, minHeight: 18, maxHeight: 80 },
  plans: { flexDirection: 'row', gap: 4, padding: 5, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: 'rgba(255,255,255,0.55)' },
  seg: { flex: 1, borderRadius: 17, paddingVertical: 12, paddingHorizontal: 10 },
  segOn: { position: 'absolute', left: 5, top: 5, bottom: 5, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: OB_BLUE, shadowColor: OB_BLUE, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  segHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  segName: { fontSize: 13, fontWeight: '700', color: OB_MUTED },
  tag: { fontSize: 9.5, fontWeight: '800', color: FROST_INK[3], backgroundColor: rgba(FROST_INK[3], 0.14), borderRadius: 999, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 2 },
  segPrice: { fontSize: 21, fontWeight: '800', marginTop: 6, color: OB_MUTED, fontVariant: ['tabular-nums'] },
  segSub: { fontSize: 11, marginTop: 2, color: '#8A90A0' },
  terms: { fontSize: 12, lineHeight: 17, color: OB_MUTED, textAlign: 'center', marginTop: 9 },
  legal: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 2 },
  faint: { fontSize: 11.5, color: '#8A90A0' },
  error: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: '#D92D20', textAlign: 'center', marginTop: 6 },
  top: { position: 'absolute', left: 22, right: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.94)', shadowColor: '#0B1020', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  chipText: { fontSize: 14, fontWeight: '700', color: OB_INK },
});

// Days, time and length for one step, opened in place on the steps page.
const OB_AT = ["7:00 am", "12:30 pm", "6:00 pm", "9:00 pm"];
const obWhen = () => {
  let sat = NOW + ((5 - fwd(NOW) + 7) % 7);
  if (sat <= NOW + 1) sat += 7; // never the same chip as Today or Tomorrow
  return [[NOW, 'Today'], [NOW + 1, 'Tomorrow'], [sat, `Sat, ${shortDate(dt(sat))}`], [null, 'No set day']];
};
function ObStepEdit({ s, tone, set }) {
  const chip = (on, label, onPress, round) => (
    <Pressable key={label + (round || '')} onPress={onPress} style={[round ? ob.dayChip : ob.whenChip, { backgroundColor: on ? tone : '#F1F3F7' }]}>
      <Text style={[ob.whenText, { color: on ? '#FFFFFF' : OB_INK }]}>{label}</Text>
    </Pressable>
  );
  const pickDate = (d) => set(d ? { date: d, days: d >= WK && d < WK + 7 ? D7(d - WK) : D7() } : { date: undefined, days: D7() });
  return (
    <View style={[ob.stepEdit, { borderColor: rgba(tone, 0.3), backgroundColor: rgba(tone, 0.06) }]}>
      <Text style={ob.editLbl}>{s.type === 'habit' ? 'How often' : 'When'}</Text>
      <View style={ob.chipRow}>
        {s.type === 'habit'
          ? DN.map((d, i) => chip(!!s.days[i], d[0], () => set({ freq: 0, days: s.days.map((v, j) => (j === i ? (v ? 0 : 1) : v)) }), i))
          : obWhen().map(([d, l]) => chip(d ? s.date === d : !s.date && !s.days.some(Boolean), l, () => pickDate(d)))}
      </View>
      <Text style={ob.editLbl}>What time</Text>
      <View style={ob.chipRow}>
        {(s.when === 'time' && !OB_AT.includes(s.at) ? [s.at, ...OB_AT] : OB_AT).map((t) => chip(s.when === 'time' && s.at === t, t, () => set({ when: 'time', at: t })))}
        {chip(s.when !== 'time', 'Anytime', () => set({ when: 'Anytime' }))}
      </View>
      {s.when === 'time' && <>
        <Text style={ob.editLbl}>How long</Text>
        <View style={ob.chipRow}>{(['15m', '30m', '1h'].includes(s.len) ? ['15m', '30m', '1h'] : ['15m', '30m', s.len, '1h']).map((l) => chip(s.len === l, lenTxt(l), () => set({ len: l })))}</View>
      </>}
    </View>
  );
}

// pages: the intro slides before sign-in (welcome), or the build pages after it. paywall(plan, finish) draws the paywall page.
function Onboard(props) {
  const { onDone, pages = OB_PAGES, paywall = null } = props;
  const insets = useSafeAreaInsets();
  const { p } = useLocalSearchParams();
  const [i, setI] = useState(Math.max(0, pages.indexOf(p)));
  const [dir, setDir] = useState(1);
  const page = pages[i];
  const go = (n) => { Keyboard.dismiss(); setDir(n >= i ? 1 : -1); setI(Math.max(0, Math.min(pages.length - 1, n))); };
  const next = () => (i === pages.length - 1 ? finish() : go(i + 1));
  const [tiles, setTiles] = useState(OB_GOALS);
  const [mode, setMode] = useState('goal'); // set up a goal or a project
  const [picked, setPicked] = useState([]); // the one goal or project picked (array so the rest stays general)
  const [stepKind, setStepKind] = useState('habit');
  const [openStep, setOpenStep] = useState(null); // step opened to set its days and time
  const [stepText, setStepText] = useState('');
  const [listening, setListening] = useState(false);
  const [burst, setBurst] = useState(null);
  const [ownOpen, setOwnOpen] = useState(false);
  const [ownText, setOwnText] = useState('');
  const [extra, setExtra] = useState([]); // loose to-dos typed on the steps page
  const [extraText, setExtraText] = useState('');
  const [dump, setDump] = useState('');
  const [phase, setPhase] = useState('type'); // type | sorting | sorted
  const [sorted, setSorted] = useState([]);
  const typer = useRef(null);
  const goals = tiles.filter((g) => picked.includes(g.name));
  const toggleGoal = (g) => {
    if (picked.includes(g.name)) return setPicked([]);
    setPicked([g.name]);
    setBurst({ name: g.name, k: Date.now() });
  };
  const addOwn = (text) => {
    const name = text.trim();
    setOwnOpen(false); setOwnText('');
    if (!name || tiles.some((g) => g.name.toLowerCase() === name.toLowerCase())) return;
    springNext();
    const g = obOwn(name, [], mode);
    setTiles((ts) => [...ts, g]);
    setPicked([g.name]); setBurst({ name: g.name, k: Date.now() });
  };
  // Your own habit (every day at 7 pm) or to-do (today, any time) on the goal; times can change later in the app.
  const addStep = (g, text) => {
    const name = text.trim();
    setStepText('');
    if (!name) return;
    springNext();
    const nm = name.charAt(0).toUpperCase() + name.slice(1), id = `mine-${Date.now()}`;
    const s = stepKind === 'habit' ? hb(id, nm, ALL, '7:00 pm') : { ...td(NOW, nm), id, when: 'Anytime' };
    setTiles((ts) => ts.map((x) => (x.name === g.name ? { ...x, steps: [...x.steps, s] } : x)));
    setOpenStep(id); // your own step opens so you can set when it happens
  };
  const editStep = (g, s, patch) => setTiles((ts) => ts.map((x) => (x.name === g.name ? { ...x, steps: x.steps.map((v) => (v.id === s.id ? { ...v, ...patch } : v)) } : x)));
  const toggleStep = (g, s) => setTiles((ts) => ts.map((x) => (x.name === g.name ? { ...x, steps: x.steps.map((v) => (v.id === s.id ? { ...v, on: !v.on } : v)) } : x)));
  const addExtra = (text) => {
    const name = text.trim();
    setExtraText('');
    if (!name) return;
    springNext();
    setExtra((xs) => [...xs, { ...td(NOW, name.charAt(0).toUpperCase() + name.slice(1)), when: 'Anytime', id: `extra-${Date.now()}` }]);
  };
  // The dump types itself in, like someone talking, until they tap the box to type their own.
  const autoType = () => {
    clearInterval(typer.current);
    let n = 0;
    setDump(''); setListening(true);
    typer.current = setInterval(() => { n += 2; setDump(OB_DUMP.slice(0, n)); if (n >= OB_DUMP.length) { clearInterval(typer.current); setListening(false); } }, 40);
  };
  useEffect(() => () => clearInterval(typer.current), []);
  const sortIt = () => {
    clearInterval(typer.current); setListening(false); Keyboard.dismiss();
    setPhase('sorting');
    setTimeout(() => { setSorted(obSort(dump, goals)); setPhase('sorted'); }, 1300);
  };
  // What the plan looks like now: picked goals with their switched-on steps, plus loose to-dos and dump items.
  const built = () => {
    const fresh = (s) => (s.type === 'habit' ? { ...s, from: NOW } : s);
    const gs = goals.map((g) => ({ ...g, steps: [...g.steps.filter((s) => s.on), ...sorted.filter((x) => x.step && x.g === g.name).map((x) => x.step)].map(fresh) }));
    const loose = [...extra, ...sorted.filter((x) => x.step && !x.g).map((x) => x.step)].map(fresh);
    const notes = sorted.filter((x) => x.type === 'note').map((x) => ({ id: `ob-${x.i}`, day: 'Today', title: x.name, parts: [{ h: '', b: x.raw }] }));
    return { goals: gs, loose, notes };
  };
  const finish = () => onDone(built());
  const ei = OB_EXPLAIN_KEYS.indexOf(page), bi = OB_BUILD.indexOf(page);
  const glow = ei >= 0 ? FROST_INK[OB_EXPLAIN[page].glow] : OB_GLOW[page];

  const body = () => {
    if (ei >= 0) {
      const e = OB_EXPLAIN[page];
      return (
        <>
          <e.Demo />
          <View style={{ alignItems: 'center', marginTop: 14 }}>
            <ObPop delay={60}><Text style={ob.eyebrow}>{e.eyebrow}</Text></ObPop>
            <ObReveal text={e.title} style={ob.h1} center delay={140} />
            <ObPop delay={520}><Text style={[ob.sub, { textAlign: 'center' }]}>{e.sub}</Text></ObPop>
          </View>
        </>
      );
    }
    if (page === 'goals')
      return (
        <>
          <ObReveal text={'What do you want\nto start with?'} style={ob.h2} delay={60} gap={8} />
          <ObPop delay={380}><Text style={ob.sub}>Pick one to set up now. Add more any time in Plans.</Text></ObPop>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            {[['goal', 'A goal', 'Something you keep up, or a number to reach'], ['project', 'A project', 'Something with a finish line']].map(([id, label, line], j) => {
              const on = mode === id;
              return (
                <ObPop key={id} delay={300 + j * 80} style={{ flex: 1 }}>
                  <Pressable onPress={() => { if (!on) { springNext(); setMode(id); setPicked([]); setOwnOpen(false); } }} style={[ob.tile, { minHeight: 0 }, on && { backgroundColor: '#FFFFFF', borderColor: OB_BLUE }]}>
                    <Text style={[ob.rowName, { fontSize: 17 }]}>{label}</Text>
                    <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 3, lineHeight: 15 }]}>{line}</Text>
                  </Pressable>
                </ObPop>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            {tiles.filter((g) => g.mode === mode).map((g, j) => {
              const on = picked.includes(g.name), tone = FROST_INK[g.color];
              return (
                <ObPop key={`${mode}-${g.name}`} delay={120 + j * 45} style={{ width: (OB_SW - 10) / 2 }}>
                  <Pressable onPress={() => toggleGoal(g)} style={[ob.tile, on && { backgroundColor: '#FFFFFF', borderColor: tone }, !on && picked.length > 0 && { opacity: 0.55 }]}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tone }} />
                    <Text style={[ob.rowName, { fontSize: 16, marginTop: 8 }]} numberOfLines={1}>{g.tile ?? g.name}</Text>
                    <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 3, lineHeight: 15 }]} numberOfLines={2}>{g.hint}</Text>
                    {on && <View style={[ob.tick, { backgroundColor: tone }]}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>✓</Text></View>}
                    {on && burst?.name === g.name && <ObBurst key={burst.k} color={tone} size={70} />}
                  </Pressable>
                </ObPop>
              );
            })}
            <ObPop key={`own-${mode}`} delay={300} style={{ width: OB_SW }}>
              {ownOpen ? (
                <View style={[ob.tile, { minHeight: 0, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center' }]}>
                  <TextInput autoFocus value={ownText} onChangeText={setOwnText} onSubmitEditing={(e) => addOwn(e.nativeEvent.text)} placeholder={mode === 'goal' ? 'Name your goal, like Drink more water' : 'Name your project, like Plan a wedding'} placeholderTextColor="#9AA0AC" returnKeyType="done" style={{ flex: 1, fontSize: 16, fontWeight: '600', color: OB_INK, paddingVertical: 4 }} />
                  <Pressable hitSlop={10} onPress={() => addOwn(ownText)}><Text style={{ fontSize: 15, fontWeight: '800', color: OB_BLUE }}>Add</Text></Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setOwnOpen(true)} style={[ob.tile, { minHeight: 0, alignItems: 'center' }]}><Text style={[ob.rowName, { fontSize: 16 }]}>＋ Your own {mode}</Text></Pressable>
              )}
            </ObPop>
          </View>
        </>
      );
    if (page === 'steps')
      return (
        <>
          <ObReveal text={'Here are your\nsteps'} style={ob.h2} delay={60} gap={8} />
          <ObPop delay={380}><Text style={ob.sub}>Tap a step to set its days and time. Add your own, or switch off what doesn't fit.</Text></ObPop>
          <View style={{ gap: 12, marginTop: 20 }}>
            {goals.map((g, gi) => {
              const tone = FROST_INK[g.color];
              return (
                <ObPop key={g.name} delay={350 + gi * 120} style={[ob.card, { padding: 16 }]}>
                  <View style={ob.cardHead}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tone }} /><Text style={[ob.rowName, { fontSize: 16 }]} numberOfLines={1}>{g.name}</Text></View>
                    <ObTag label={KIND_LABEL[g.kind]} color={tone} />
                  </View>
                  {!g.steps.length && <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 10, fontSize: 13 }]}>No steps yet. Add habits and to-dos for it in Plans.</Text>}
                  {g.steps.map((s) => (
                    <View key={s.id}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12 }}>
                        <Pressable hitSlop={10} onPress={() => toggleStep(g, s)}><Box done={s.on} tone={tone} round={s.type === 'habit'} size={20} /></Pressable>
                        <Pressable onPress={() => { springNext(); setOpenStep(openStep === s.id ? null : s.id); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', opacity: s.on ? 1 : 0.45 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={[ob.rowName, { fontSize: 15 }]}>{s.name}</Text>
                            <Text style={[ob.rowGoal, { color: openStep === s.id ? tone : OB_MUTED }]}>{s.type === 'habit' ? 'Habit' : 'To-do'} · {summary(s)}</Text>
                          </View>
                          <View style={[ob.editPill, { backgroundColor: openStep === s.id ? tone : rgba(tone, 0.12) }]}><Text style={[ob.whenText, { color: openStep === s.id ? '#FFFFFF' : tone }]}>{openStep === s.id ? 'Done' : 'Edit'}</Text></View>
                        </Pressable>
                      </View>
                      {openStep === s.id && <ObStepEdit s={s} tone={tone} set={(patch) => editStep(g, s, { ...patch, on: true })} />}
                    </View>
                  ))}
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 16 }}>
                    {[['habit', 'Habit'], ['todo', 'To-do']].map(([k, l]) => (
                      <Pressable key={k} onPress={() => setStepKind(k)} style={[ob.kindChip, stepKind === k && { backgroundColor: tone, borderColor: tone }]}><Text style={[ob.kindChipText, stepKind === k && { color: '#FFFFFF' }]}>{l}</Text></Pressable>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, borderRadius: 12, backgroundColor: '#F1F3F7', paddingHorizontal: 12 }}>
                    <TextInput value={stepText} onChangeText={setStepText} onSubmitEditing={(e) => addStep(g, e.nativeEvent.text)} blurOnSubmit={false} placeholder={stepKind === 'habit' ? 'Add a habit, like Stretch' : 'Add a to-do, like Book a check-up'} placeholderTextColor="#9AA0AC" returnKeyType="done" style={{ flex: 1, height: 44, fontSize: 15, color: OB_INK }} />
                    <Pressable hitSlop={10} onPress={() => addStep(g, stepText)}><Text style={{ fontSize: 15, fontWeight: '800', color: tone }}>Add</Text></Pressable>
                  </View>
                </ObPop>
              );
            })}
            <ObPop delay={350 + goals.length * 120} style={[ob.card, { padding: 16 }]}>
              <Text style={[ob.rowName, { fontSize: 16 }]}>Anything else to get done?</Text>
              <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 2, fontSize: 13 }]}>{`To-dos that aren't part of your ${mode} go straight to today.`}</Text>
              {extra.map((x) => (
                <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12 }}>
                  <Box done={false} tone={SAND[1]} size={20} />
                  <Text style={[ob.rowName, { fontSize: 15, flex: 1 }]}>{x.name}</Text>
                  <Pressable hitSlop={10} onPress={() => { springNext(); setExtra((xs) => xs.filter((v) => v.id !== x.id)); }}><Text style={{ fontSize: 18, color: OB_MUTED }}>×</Text></Pressable>
                </View>
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, borderRadius: 12, backgroundColor: '#F1F3F7', paddingHorizontal: 12 }}>
                <TextInput value={extraText} onChangeText={setExtraText} onSubmitEditing={(e) => addExtra(e.nativeEvent.text)} blurOnSubmit={false} placeholder="Add a to-do, like Call mom" placeholderTextColor="#9AA0AC" returnKeyType="done" style={{ flex: 1, height: 44, fontSize: 15, color: OB_INK }} />
                <Pressable hitSlop={10} onPress={() => addExtra(extraText)}><Text style={{ fontSize: 15, fontWeight: '800', color: OB_BLUE }}>Add</Text></Pressable>
              </View>
            </ObPop>
          </View>
        </>
      );
    if (page === 'dump')
      return (
        <>
          <ObReveal text={'Try a brain dump'} style={ob.h2} delay={60} gap={8} />
          <ObPop delay={380}><Text style={ob.sub}>Type everything on your mind, in any order. Tsumiki puts each thing in its place: your day, your {mode}, or Notes.</Text></ObPop>
          {phase === 'type' && (
            <ObPop delay={450} style={[ob.card, { marginTop: 20, padding: 16, minHeight: 190 }]}>
              <TextInput multiline value={dump} onFocus={() => { clearInterval(typer.current); setListening(false); }} onChangeText={setDump} placeholder="What's on your mind? Bills, errands, ideas, habits you want to start…" placeholderTextColor="#9AA0AC" style={{ fontSize: 18, lineHeight: 26, fontWeight: '500', color: OB_INK, minHeight: 120, textAlignVertical: 'top' }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                {listening ? <Text style={[ob.rowGoal, { color: OB_MUTED, fontSize: 13 }]}>Listening…</Text>
                  : <Pressable hitSlop={8} onPress={autoType}><Text style={{ fontSize: 14, fontWeight: '700', color: OB_BLUE }}>Use an example</Text></Pressable>}
                <Pressable onPress={autoType} style={ob.mic}><ObPulse color={FROST_INK[2]} radius={24} /><View style={{ width: 14, height: 20, borderRadius: 7, backgroundColor: '#fff' }} /></Pressable>
              </View>
            </ObPop>
          )}
          {phase === 'sorting' && <ObOrb />}
          {phase === 'sorted' && (
            <View style={{ marginTop: 20, gap: 10 }}>
              <ObPop delay={0}><Text style={[ob.eyebrow, { textAlign: 'left' }]}>SORTED ✓  {sorted.length} THINGS</Text></ObPop>
              {sorted.map((x, j) => {
                const [label, c] = OB_TYPE[x.type], g = goals.find((v) => v.name === x.g), tone = g ? FROST_INK[g.color] : FROST_INK[c];
                return (
                  <ObPop key={x.i} delay={80 + j * 110} from={30} style={[ob.card, { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                    <ObTag label={label} color={FROST_INK[c]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[ob.rowName, { fontSize: 15 }]}>{x.name}</Text>
                      <Text style={[ob.rowGoal, { color: tone }]}>→ {x.dest}</Text>
                    </View>
                  </ObPop>
                );
              })}
            </View>
          )}
        </>
      );
    if (page === 'unfold') return <ObUnfold plan={built()} />;
    return null;
  };

  const footer = () => {
    if (page === 'goals') return <ObCta label={picked.length ? 'Next' : `Pick a ${mode}`} disabled={!picked.length} onPress={next} />;
    if (page === 'dump') return phase === 'sorted' ? <ObCta label="Add to my plan" onPress={next} /> : <ObCta label={phase === 'sorting' ? 'Sorting…' : 'Sort it'} disabled={!dump.trim() || phase === 'sorting'} onPress={sortIt} />;
    if (page === 'unfold') return <ObCta label="Looks good" onPress={next} />;
    return <ObCta label={page === 'intro' ? 'Get started' : 'Next'} onPress={next} />;
  };

  if (page === 'paywall') return <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0 }}>{paywall ? paywall(built(), finish) : <ObPaywall plan={built()} onBuy={finish} />}</View>;
  // Sign-in looks different on purpose: the stack on the photo, the choice on a white sheet.
  if (page === 'signin')
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ObGlow key="signin" color={OB_BLUE} />
        <View style={[ob.header]}>
          <Pressable hitSlop={12} onPress={() => go(i - 1)}><View style={ob.navPill}><Text style={ob.nav}>‹ Back</Text></View></Pressable>
        </View>
        <ObEnter dir={dir}>
          <View style={{ flex: 1, justifyContent: 'center' }}><ObIntroDemo small /></View>
          <ObPop delay={250} from={80} style={[ob.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5D9E1', alignSelf: 'center', marginBottom: 18 }} />
            <ObReveal text="Save your plan" style={[ob.h1, { color: OB_INK, textShadowColor: 'transparent', fontSize: 34, lineHeight: 40 }]} center delay={450} />
            <ObPop delay={750}><Text style={[ob.sub, { color: OB_MUTED, textAlign: 'center', textShadowColor: 'transparent', marginBottom: 22 }]}>Sign in so your plan is here tomorrow.</Text></ObPop>
            <View style={{ gap: 10 }}>
              <ObCta label={'\uF8FF  Continue with Apple'} bg="#000000" onPress={next} />
              <ObCta label="Continue with email" bg="#FFFFFF" fg={OB_INK} onPress={next} style={{ borderWidth: 1.5, borderColor: '#D5D9E1' }} />
            </View>
            <Text style={[ob.fine, { color: OB_MUTED, textShadowColor: 'transparent', marginTop: 14 }]}>By continuing you agree to the Terms and Privacy Policy.</Text>
          </ObPop>
        </ObEnter>
      </View>
    );

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ObGlow key={glow} color={glow} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingBottom: insets.bottom + 6 }}>
        <View style={ob.header}>
          <Pressable hitSlop={12} disabled={!i} onPress={() => (page === 'dump' && phase !== 'type' ? (setPhase('type'), setSorted([])) : go(i - 1))} style={{ width: 84, opacity: i ? 1 : 0 }}>
            <View style={ob.navPill}><Text style={ob.nav}>‹ Back</Text></View>
          </Pressable>
          {bi >= 0 ? <ObSegs n={OB_BUILD.length} at={bi} /> : <View style={{ flex: 1 }} />}
          <Pressable hitSlop={12} disabled={ei < 0} onPress={() => (pages.includes('signin') ? go(pages.indexOf('signin')) : finish())} style={{ width: 84, alignItems: 'flex-end', opacity: ei >= 0 ? 1 : 0 }}>
            <View style={ob.navPill}><Text style={ob.nav}>Skip</Text></View>
          </Pressable>
        </View>
        <ScrollView key={page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, flexGrow: 1 }}>
          <ObEnter dir={dir}>{body()}</ObEnter>
        </ScrollView>
        <View style={{ paddingHorizontal: 20, gap: 12, paddingTop: 6, marginBottom: page === 'paywall' ? 4 : OB_LIFT }}>
          {ei >= 0 && <View style={{ flexDirection: 'row', justifyContent: 'center' }}>{OB_EXPLAIN_KEYS.map((pg, j) => <ObDot key={pg} on={j === ei} />)}</View>}
          {footer()}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
// The orb while the dump sorts: pops in, breathes, sparks fly.
function ObOrb() {
  const v = useRef(new Animated.Value(0)).current;
  const t = useObLoop(900);
  useEffect(() => { Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 9, stiffness: 160 }).start(); }, []);
  return (
    <View style={{ height: 300, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ width: 120, height: 120, transform: [{ scale: Animated.multiply(v, obK(t, [[0, 1], [0.5, 1.08], [1, 1]])) }] }}>
        <ObBurst color={FROST_INK[2]} size={110} />
        <Svg width={120} height={120}>
          <Defs><RadialGradient id="oborb2" cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor="#E4D9FF" /><Stop offset="0.5" stopColor={FROST_INK[2]} /><Stop offset="1" stopColor={OB_BLUE} /></RadialGradient></Defs>
          <Circle cx={60} cy={60} r={56} fill="url(#oborb2)" />
        </Svg>
      </Animated.View>
      <Text style={[ob.sub, { marginTop: 22 }]}>Sorting…</Text>
    </View>
  );
}
// "Your day is ready": today's rows fly in one by one and land in their slots, in goal colours; then the goals line up under it.
function ObUnfold({ plan }) {
  const items = itemsOn(plan.goals, plan.loose, NOW);
  const shown = items.slice(0, 9);
  const vals = useRef(shown.map(() => new Animated.Value(0))).current;
  const ready = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([Animated.delay(550), Animated.stagger(150, vals.map((v) => Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 12, stiffness: 120 }))),
      Animated.spring(ready, { toValue: 1, useNativeDriver: true, damping: 10, stiffness: 160 })]).start();
  }, []);
  return (
    <>
      <ObReveal text={'Your day\nis ready'} style={ob.h2} delay={60} gap={8} />
      <ObPop delay={380}><Text style={ob.sub}>{items.length} {items.length === 1 ? 'thing' : 'things'} on today, in the colour of what it's for. Your {plan.goals[0]?.kind === 'Finish' ? 'project' : 'goal'} is under it, in Plans.</Text></ObPop>
      <View style={[ob.card, { marginTop: 18, paddingHorizontal: 16, paddingVertical: 8 }]}>
        <View style={[ob.cardHead, { height: 34 }]}>
          <Text style={ob.k}>{dt(NOW).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase()}</Text>
          <Animated.Text style={[ob.status, { color: FROST_INK[3], opacity: ready, transform: [{ scale: ready.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]}>Ready ✓</Animated.Text>
        </View>
        {!shown.length && <Text style={[ob.rowGoal, { color: OB_MUTED, fontSize: 14, paddingVertical: 14 }]}>Nothing lands on today. Your steps start later this week.</Text>}
        {shown.map((x, j) => {
          const tone = toneOf(x.g, x.s)[1], v = vals[j], side = j % 2 ? 1 : -1;
          return (
            <Animated.View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', height: 50, borderTopWidth: j ? StyleSheet.hairlineWidth : 0, borderColor: 'rgba(20,24,34,0.12)', opacity: obK(v, [[0, 0], [0.3, 1]]),
              transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [side * 140, 0] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${side * 9}deg`, '0deg'] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.15, 1] }) }] }}>
              <Text style={ob.time}>{x.s.when === 'Anytime' ? 'Any' : x.t}</Text>
              <View style={{ width: 20, height: 20, borderRadius: x.s.type === 'habit' ? 10 : 5, borderWidth: 2, borderColor: tone, marginRight: 12 }} />
              <View style={{ flex: 1 }}>
                <Text style={ob.rowName} numberOfLines={1}>{x.s.name}</Text>
                <Text style={[ob.rowGoal, { color: x.g ? tone : OB_MUTED }]} numberOfLines={1}>{x.g ? `↳ ${x.g.name}` : 'On its own'}</Text>
              </View>
            </Animated.View>
          );
        })}
        {items.length > shown.length && <Text style={[ob.rowGoal, { color: OB_MUTED, fontSize: 13, paddingVertical: 8 }]}>+{items.length - shown.length} more</Text>}
      </View>
      {plan.goals.map((g) => {
        const tone = FROST_INK[g.color], hab = g.steps.filter((s) => s.type === 'habit').length;
        return (
          <Animated.View key={g.name} style={[ob.card, { marginTop: 14, padding: 16, opacity: ready, transform: [{ translateY: ready.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }]}>
            <View style={ob.cardHead}><Text style={ob.k}>{g.kind === 'Finish' ? 'YOUR PROJECT' : 'YOUR GOAL'}</Text><ObTag label={KIND_LABEL[g.kind]} color={tone} /></View>
            <Text style={{ fontSize: 20, fontWeight: '800', color: OB_INK, letterSpacing: -0.3, marginTop: 8 }}>{g.name}</Text>
            <Text style={[ob.rowGoal, { color: OB_MUTED, marginTop: 2 }]}>{metaOf(g)} · {hab} {hab === 1 ? 'habit' : 'habits'} · {g.steps.length - hab} to-dos</Text>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: rgba(tone, 0.14), marginTop: 12 }} />
            {g.steps.map((s) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12 }}>
                <View style={{ width: 18, height: 18, borderRadius: s.type === 'habit' ? 9 : 5, borderWidth: 2, borderColor: tone }} />
                <View style={{ flex: 1 }}><Text style={[ob.rowName, { fontSize: 14 }]}>{s.name}</Text><Text style={[ob.rowGoal, { color: OB_MUTED }]}>{s.type === 'habit' ? 'Habit' : 'To-do'} · {summary(s)}</Text></View>
              </View>
            ))}
          </Animated.View>
        );
      })}
      {plan.notes.length > 0 && <Animated.View style={{ marginTop: 12, opacity: ready, alignSelf: 'flex-start' }}><ObChip t={`${plan.notes.length} in Notes`} c={2} /></Animated.View>}
    </>
  );
}
const ob = StyleSheet.create({
  h1: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8, color: '#FFFFFF', textAlign: 'center', ...ON_PHOTO },
  h2: { fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -0.8, color: '#FFFFFF', ...ON_PHOTO },
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 2, color: '#FFFFFF', textAlign: 'center', marginBottom: 8, ...ON_PHOTO },
  sub: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: '#FFFFFF', marginTop: 10, ...ON_PHOTO },
  fine: { fontSize: 12.5, lineHeight: 17, fontWeight: '500', color: '#FFFFFF', textAlign: 'center', ...ON_PHOTO },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, shadowColor: '#0B1020', shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  frost: { backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)' },
  sheet: { backgroundColor: '#F4F6FA', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 24, paddingTop: 10 },
  tile: { backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 18, padding: 14, minHeight: 104, borderWidth: 2.5, borderColor: 'transparent' },
  tick: { position: 'absolute', top: 10, right: 10, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -11, alignSelf: 'center', paddingHorizontal: 10, height: 22, borderRadius: 11, justifyContent: 'center' },
  k: { fontSize: 11, fontWeight: '700', letterSpacing: 1.3, color: OB_MUTED },
  status: { fontSize: 13, fontWeight: '700' },
  statusAbs: { position: 'absolute', right: 0, top: 0, width: 120, textAlign: 'right' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  time: { width: 44, fontSize: 12, fontWeight: '600', color: OB_MUTED },
  rowName: { fontSize: 15, fontWeight: '700', color: OB_INK },
  rowGoal: { fontSize: 12, fontWeight: '600' },
  tag: { paddingHorizontal: 9, height: 22, borderRadius: 11, justifyContent: 'center', alignSelf: 'flex-start' },
  tagText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.92)', shadowColor: '#0B1020', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  chipText: { fontSize: 13, fontWeight: '700', color: OB_INK },
  orbLabel: { position: 'absolute', fontSize: 13, fontWeight: '800', color: '#FFFFFF', ...ON_PHOTO },
  editPill: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center', marginLeft: 8 },
  stepEdit: { marginTop: 10, marginLeft: 32, borderRadius: 14, borderWidth: 1, padding: 12, paddingTop: 4 },
  editLbl: { fontSize: 12, fontWeight: '700', color: OB_MUTED, marginTop: 10, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  whenChip: { height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: 'center' },
  dayChip: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  whenText: { fontSize: 12.5, fontWeight: '700' },
  kindChip: { height: 30, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1.5, borderColor: '#D5D9E1', justifyContent: 'center' },
  kindChipText: { fontSize: 13, fontWeight: '700', color: OB_INK },
  mic: { width: 48, height: 48, borderRadius: 24, backgroundColor: FROST_INK[2], alignItems: 'center', justifyContent: 'center' },
  cta: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ctaText: { fontSize: 17, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, height: 52 },
  navPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.24)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', justifyContent: 'center', alignSelf: 'flex-start' },
  nav: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  stage: { width: OB_SW, height: 340, alignSelf: 'center' },
  segFill: { position: 'absolute', left: 0, top: 0, bottom: 0, right: 0, backgroundColor: '#FFFFFF', borderRadius: 2 },
});


let st = mkSt();
applyLook('frost');
FONT.v = 'sf';
function mkSt() { return StyleSheet.create({
  rowNew: { backgroundColor: L('#EEF2F7'), borderRadius: 10, marginHorizontal: -8, paddingHorizontal: 8 },
  newTag: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, backgroundColor: C.tint },
  toast: { marginHorizontal: 16, marginTop: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 12 },
  flowTop: { paddingHorizontal: 24, paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  field: { marginTop: 16, height: 52, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, fontWeight: '500', fontSize: 16, color: C.ink },
  opt: { marginBottom: 10, padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
  optOn: { borderColor: C.accent, borderWidth: 1.5, backgroundColor: L('#EEF2F7') },
  datePill: { marginTop: 10, alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 9, backgroundColor: C.white, borderWidth: 1, borderColor: C.plan },
  ckRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 46, borderBottomWidth: 1, borderBottomColor: C.line },
  ck: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: L('#B9B3A7'), alignItems: 'center', justifyContent: 'center' },
  sched: { padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  sumChip: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8, backgroundColor: C.tint },
  chipOpt: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  dayTog: { flex: 1, height: 38, borderRadius: 9, backgroundColor: C.empty, alignItems: 'center', justifyContent: 'center' },
  stepBtn: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  logBtn: { height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.plan, alignItems: 'center', justifyContent: 'center' },
  addRow: { marginTop: 12, height: 50, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 10 },
  numField: { height: 42, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, fontWeight: '500', fontSize: 15, color: C.ink },
  bigBtn: { height: 54, borderRadius: 16, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  header: { paddingTop: 12, paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  seg: { marginTop: 16, marginHorizontal: 24, padding: 4, backgroundColor: C.seg, borderRadius: 16, borderWidth: 1.5, borderColor: C.edge, flexDirection: 'row', gap: 4, overflow: 'hidden' },
  segItem: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  now: { marginTop: 16, backgroundColor: C.accent, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  focusBtn: { height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.white, justifyContent: 'center' },
  focusAct: { flex: 1, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chips: { marginTop: 12, flexDirection: 'row', gap: 8 },
  chip: { flex: 1, height: 40, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: 46, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 12 },
  held: { zIndex: 10, borderRadius: 14, marginHorizontal: -10, paddingHorizontal: 10, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  timeBub: { width: 44, marginLeft: -4, paddingVertical: 3, borderRadius: 999, alignItems: 'center', backgroundColor: '#2F7BF6' },
  openRow: { backgroundColor: C.white, borderRadius: 14, marginHorizontal: -10, paddingHorizontal: 10, paddingBottom: 12, marginVertical: 4 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 53, minHeight: 32 },
  miniBtn: { height: 34, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderWidth: 1.5, borderColor: C.accent },
  card: { marginTop: 16, marginHorizontal: 24, backgroundColor: C.white, borderRadius: 22, borderWidth: 1.5, borderColor: C.edge, paddingVertical: 12, paddingHorizontal: 16 },
  dayPill: { width: 36, paddingVertical: 4, borderRadius: 10, alignItems: 'center' },
  cell: { height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center', gap: 3 },
  notesPill: { height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: C.white, justifyContent: 'center', marginBottom: 4 },
  input: { marginTop: 16, marginHorizontal: 24, height: 52, paddingLeft: 16, paddingRight: 8, backgroundColor: C.white, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mic: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  found: { marginTop: 12, marginHorizontal: 24, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: C.tint, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pillBtn: { height: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.accent, justifyContent: 'center' },
  folder: { width: '48.8%', height: 60, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.white, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, justifyContent: 'space-between' },
  note: { paddingVertical: 12, paddingHorizontal: 16, backgroundColor: C.white, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, gap: 2 },
  trash: { width: 84, marginLeft: 8, borderRadius: 14, backgroundColor: L('#F6E3DF'), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  pGroup: { marginHorizontal: 24, backgroundColor: C.white, borderRadius: 22, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 16 },
  pRow: { minHeight: 50, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line },
}); }

// The sky photo and its shade, behind every Frost screen (tabs, welcome, sign-in, onboarding, paywall).
function Sky() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={backdrop} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs><LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#08080A" stopOpacity={0.06} /><Stop offset="0.5" stopColor="#08080A" stopOpacity={0.16} /><Stop offset="1" stopColor="#08080A" stopOpacity={0.34} />
        </LinearGradient></Defs>
        <Rect width="10" height="10" fill="url(#shade)" />
      </Svg>
    </View>
  );
}

export {
  Sky, OB_PAGES, OB_EXPLAIN_KEYS, OB_BLUE, OB_INK, OB_MUTED, ObCta, ObPop, ObReveal, ObGlow, ObIntroDemo,
  C, LOOK, FONT, T, Over, ON_PHOTO, FROST_INK, PALETTE, SAND, backdrop, st, ob, pw, rgba,
  setNow, isProject, dt, num, wd, longDate, shortDate, fmt, numberize, itemsOn, isDone, occurs, summary, toneOf, hm, td, hb, mk, D7, ALL,
  springNext, easeNext, useDir, Stagger, Header, Sheet, Toast, Dock, DOCK_H, DOCK_SPACE,
  MyDay, GoalsTab, Rhythm, Notes, Profile, NewGoal, FocusSheet, ProfileSheet, NoteSheet, AmountSheet, ItemSheet, Onboard, ObPaywall, NO,
};
