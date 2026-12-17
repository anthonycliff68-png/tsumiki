import { router } from 'expo-router';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { C } from '@/frost/ui';
import { TimePickerSheet } from '@/components/TimePickerSheet';
import { copy } from '@/copy';
import {
  BrainDumpError,
  useAddFromDump,
  useAnchors,
  useGiveAiConsent,
  useHabits,
  useMyProfile,
  useNoteFolders,
  useSortDump,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { goBack } from '@/lib/back';
import { shortDay, tickedCount, toLookRows, type LookRow } from '@/lib/brainDump';
import { addDays, localDateString } from '@/lib/dates';
import { formatTime } from '@/lib/times';

// Frost: the white sheet, SF Pro, the one blue. Ponytail: local pieces, not shared, until a second screen wants them.
function Screen({ children }: { color?: string; underDock?: boolean; children: React.ReactNode }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.sheet }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}
const Display = ({ children }: { size?: number; line?: number; children: React.ReactNode }) => <Text style={styles.display}>{children}</Text>;
const Eyebrow = ({ children }: { color?: string; children: React.ReactNode }) => <Text style={styles.eyebrow}>{children}</Text>;
function PrimaryButton({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [styles.primary, (disabled || busy) && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}>
      {busy ? <ActivityIndicator color={C.on} /> : <Text style={styles.primaryText}>{label}</Text>}
    </Pressable>
  );
}
const TextButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 8 }}>
    <Text style={styles.textButton}>{label}</Text>
  </Pressable>
);
const MicIcon = ({ on }: { on: boolean }) => (
  <Svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke={C.on} strokeWidth={1.8}>
    {on ? <Rect x={7} y={7} width={10} height={10} rx={2} fill={C.on} /> : <><Rect x={9} y={3} width={6} height={11} rx={3} /><Path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
  </Svg>
);
const MIC = C.accent;
const SPARK = C.accent;

/**
 * The brain dump. Tap the mic and ramble, tap again, take a short look at what
 * it sorted, tap Add. The words are never thrown away: every failure leaves
 * them on screen to try again.
 */
export default function BrainDumpScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const profile = useMyProfile(userId);
  const consent = useGiveAiConsent(userId);
  const { data: folders = [] } = useNoteFolders(userId);
  const { data: anchors = [] } = useAnchors(userId);
  const { data: habits = [] } = useHabits(userId);
  const sort = useSortDump();
  const add = useAddFromDump(userId);

  // The words: what's settled, plus what the recogniser is still unsure of.
  const [said, setSaid] = useState('');
  const [hearing, setHearing] = useState('');
  const words = `${said} ${hearing}`.trim();
  const wordsRef = useRef('');
  useEffect(() => {
    wordsRef.current = words;
  }, [words]);

  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const stopped = useRef(false);
  const startedAt = useRef(0);
  // Set on an error or on leaving the screen, so the mic never restarts itself.
  const off = useRef(false);
  useEffect(
    () => () => {
      off.current = true;
      ExpoSpeechRecognitionModule.abort();
    },
    [],
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [look, setLook] = useState<{ rows: LookRow[]; dumpId: string | null } | null>(null);

  const toTyping = () => {
    off.current = true;
    ExpoSpeechRecognitionModule.abort();
    setListening(false);
    setSaid(wordsRef.current);
    setHearing('');
    setTyping(true);
  };

  const run = (transcript: string) => {
    if (!transcript.trim()) return;
    setProblem(null);
    sort.mutate(transcript.trim(), {
      onSuccess: ({ dumpId, sorted }) => setLook({ rows: toLookRows(sorted, folders), dumpId }),
      onError: (error) => {
        const code = error instanceof BrainDumpError ? error.message : 'network';
        if (code === 'no_consent') void profile.refetch();
        setProblem(code === 'daily_cap' ? copy.brainDump.cap : code === 'not_pro' ? copy.brainDump.notPro : copy.brainDump.failed);
        toTyping();
      },
    });
  };

  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript ?? '';
    if (event.isFinal) {
      setSaid((s) => `${s} ${text}`.trim());
      setHearing('');
    } else setHearing(text);
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (event.error !== 'no-speech' && event.error !== 'aborted') toTyping();
  });
  useSpeechRecognitionEvent('end', () => {
    if (stopped.current) {
      setListening(false);
      // The last "result" lands just before "end"; let it settle first.
      setTimeout(() => run(wordsRef.current), 0);
    } else if (!off.current && Date.now() - startedAt.current > 2000) {
      // iOS ended it on its own (a long pause); keep going until they tap.
      listen();
    } else setListening(false);
  });

  // The mic swells with their voice, so they can see it's hearing them.
  const level = useRef(new Animated.Value(0)).current;
  useSpeechRecognitionEvent('volumechange', (event) => {
    Animated.timing(level, {
      toValue: Math.min(Math.max(event.value, 0) / 10, 1),
      duration: 100,
      useNativeDriver: true,
    }).start();
  });

  const listen = () => {
    startedAt.current = Date.now();
    ExpoSpeechRecognitionModule.start({
      interimResults: true,
      continuous: true,
      requiresOnDeviceRecognition: true,
      addsPunctuation: true,
      // Tuned for long free talk, and told their own words so it stops mishearing them.
      iosTaskHint: 'dictation',
      contextualStrings: [
        ...new Set(['Tsumiki', ...habits.map((h) => h.name), ...anchors.map((a) => a.label), ...folders.map((f) => f.name)]),
      ].slice(0, 100),
      volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
    });
  };

  const startListening = async () => {
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable() || !ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()) {
      return toTyping();
    }
    const permission = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    if (!permission.granted) {
      const asked = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!asked.granted) return toTyping();
    }
    stopped.current = false;
    off.current = false;
    setListening(true);
    listen();
  };

  const stopListening = () => {
    stopped.current = true;
    ExpoSpeechRecognitionModule.stop();
  };

  const header = (
    <View style={styles.header}>
      <Eyebrow color={SPARK}>✦ {copy.brainDump.title}</Eyebrow>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.brainDump.close} onPress={() => goBack()} hitSlop={12}>
        <Text style={styles.close}>✕</Text>
      </Pressable>
    </View>
  );

  if (profile.isPending) return <Screen color={SPARK} underDock={false}>{header}</Screen>;

  if (!profile.data?.ai_consent_at) {
    return (
      <Screen color={SPARK} underDock={false}>
        {header}
        <Display size={44} line={42}>
          {copy.brainDump.consentTitle}
        </Display>
        <Text style={styles.body}>{copy.brainDump.consentBody}</Text>
        <PrimaryButton label={copy.brainDump.agree} busy={consent.isPending} onPress={() => consent.mutate()} />
        <TextButton label={copy.brainDump.notNow} onPress={() => goBack()} />
      </Screen>
    );
  }

  if (look) {
    const n = tickedCount(look.rows);
    const update = (key: string, patch: Partial<LookRow>) =>
      setLook({ ...look, rows: look.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) });
    const backToWords = () => {
      setLook(null);
      toTyping();
    };

    if (look.rows.length === 0) {
      return (
        <Screen color={SPARK} underDock={false}>
          {header}
          <Display size={44} line={42}>
            {copy.brainDump.nothing}
          </Display>
          <Text style={styles.body}>{copy.brainDump.nothingBody}</Text>
          <Text style={styles.words}>{words}</Text>
          <PrimaryButton label={copy.brainDump.tryAgain} onPress={backToWords} />
        </Screen>
      );
    }

    const groups: [LookRow['kind'], string][] = [
      ['timeline', copy.brainDump.timeline],
      ['todo', copy.brainDump.todos],
      ['note', copy.brainDump.notes],
      ['habit', copy.brainDump.habits],
    ];
    return (
      <Screen color={SPARK} underDock={false}>
        {header}
        <Text style={styles.label}>{copy.brainDump.sorted(look.rows.length)}</Text>
        <Display size={44} line={42}>
          {copy.brainDump.heard}
        </Display>
        {groups.map(([kind, title]) => {
          const rows = look.rows.filter((r) => r.kind === kind);
          if (!rows.length) return null;
          return (
            <View key={kind} style={styles.group}>
              <Text style={styles.label}>{title}</Text>
              {rows.map((row) => (
                <LookItem
                  key={row.key}
                  row={row}
                  folders={folders.map((f) => f.name)}
                  momentLabel={anchors.find((a) => a.id === row.momentId)?.label ?? null}
                  onChange={(patch) => update(row.key, patch)}
                />
              ))}
            </View>
          );
        })}
        {add.isError && <Text style={styles.problem}>{copy.brainDump.addFailed}</Text>}
        <PrimaryButton
          label={copy.brainDump.add(n)}
          disabled={n === 0}
          busy={add.isPending}
          onPress={() =>
            add.mutate(look, {
              onSuccess: ({ folders: filed }) =>
                router.replace({ pathname: '/my-day', params: { dumped: filed.join(','), at: String(Date.now()) } }),
            })
          }
        />
      </Screen>
    );
  }

  const sorting = sort.isPending;
  return (
    <Screen color={MIC} underDock={false}>
      {header}
      <Display size={44} line={42}>
        {sorting ? copy.brainDump.sorting : copy.brainDump.prompt}
      </Display>

      {typing && !sorting ? (
        <TextInput
          accessibilityLabel={copy.brainDump.typePlaceholder}
          placeholder={copy.brainDump.typePlaceholder}
          placeholderTextColor={C.muted}
          selectionColor={C.accent}
          value={said}
          onChangeText={setSaid}
          multiline
          autoFocus={!said}
          scrollEnabled={false}
          maxLength={8000}
          style={[styles.words, styles.typed]}
        />
      ) : (
        <Text style={styles.words}>
          {said}
          {hearing ? <Text style={styles.hearing}> {hearing}</Text> : null}
        </Text>
      )}

      {problem && (
        <View style={styles.group}>
          <Text style={styles.problem}>{problem}</Text>
          {problem === copy.brainDump.notPro && <TextButton label={copy.brainDump.seePro} onPress={() => router.push('/pro')} />}
        </View>
      )}

      {typing ? (
        <PrimaryButton
          label={problem ? copy.brainDump.tryAgain : copy.brainDump.sort}
          disabled={!said.trim()}
          busy={sorting}
          onPress={() => run(said)}
        />
      ) : (
        !sorting && (
          <View style={styles.micWrap}>
            <Animated.View
              style={
                listening && { transform: [{ scale: level.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.3] }) }] }
              }
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={listening ? copy.brainDump.done : copy.brainDump.talk}
                onPress={() => (listening ? stopListening() : void startListening())}
                style={[styles.mic, listening && styles.micOn]}
              >
                <MicIcon on={listening} />
              </Pressable>
            </Animated.View>
            <Text style={styles.meta}>{listening ? copy.brainDump.done : copy.brainDump.talk}</Text>
            <TextButton label={copy.brainDump.typeInstead} onPress={toTyping} />
          </View>
        )
      )}
    </Screen>
  );
}

/** One row of the short look: a tick, and a tap that opens it to fix. */
function LookItem({
  row,
  folders,
  momentLabel,
  onChange,
}: {
  row: LookRow;
  folders: string[];
  momentLabel: string | null;
  onChange: (patch: Partial<LookRow>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const today = localDateString();

  const when =
    row.kind === 'note'
      ? `→ ${row.folder}`
      : [shortDay(row.day, today), momentLabel ? copy.brainDump.after(momentLabel) : row.time ? formatTime(row.time) : null]
          .filter(Boolean)
          .join(' · ');
  const days = Array.from({ length: 7 }, (_, i) => localDateString(addDays(new Date(), i)));
  const folderChoices = [...new Set([...folders, ...(row.isNewFolder && row.folder ? [row.folder] : [])])];

  return (
    <View style={[styles.item, !row.ticked && styles.itemOff]}>
      <View style={styles.itemRow}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={copy.brainDump.tick(row.title)}
          accessibilityState={{ checked: row.ticked }}
          onPress={() => onChange({ ticked: !row.ticked })}
          hitSlop={10}
          style={[styles.tick, row.ticked && styles.tickOn]}
        >
          {row.ticked && <Text style={styles.tickMark}>✓</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setOpen((v) => !v)} style={styles.itemMain}>
          <Text style={styles.itemTitle} numberOfLines={open ? undefined : 1}>
            {row.title}
          </Text>
          {row.isNewFolder && <Text style={styles.newTag}>{copy.brainDump.newFolder}</Text>}
          {!!when && <Text style={styles.when}>{when}</Text>}
        </Pressable>
      </View>

      {open && (
        <View style={styles.editor}>
          <TextInput
            accessibilityLabel={row.title}
            value={row.title}
            onChangeText={(title) => onChange({ title })}
            selectionColor={C.accent}
            style={styles.titleInput}
          />
          {(row.kind === 'timeline' || row.kind === 'todo') && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {days.map((day) => (
                <Chip key={day} on={row.day === day} onPress={() => onChange({ day })}>
                  {shortDay(day, today) ?? copy.brainDump.today}
                </Chip>
              ))}
            </ScrollView>
          )}
          {(row.kind === 'timeline' || row.kind === 'habit') && (
            <Chip on={!!row.time} onPress={() => setPicking(true)}>
              {row.time ? formatTime(row.time) : copy.brainDump.setTime}
            </Chip>
          )}
          {row.kind === 'note' && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {folderChoices.map((name) => (
                <Chip
                  key={name}
                  on={row.folder === name}
                  onPress={() => onChange({ folder: name, isNewFolder: !folders.includes(name) })}
                >
                  {name}
                </Chip>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      <TimePickerSheet
        visible={picking}
        value={row.time ?? '09:00'}
        label={copy.brainDump.time}
        onChange={(time) => onChange({ time, momentId: null })}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

function Chip({ on, onPress, children }: { on: boolean; onPress: () => void; children: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={styles.chipText}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingTop: 28, paddingBottom: 60, gap: 16 },
  display: { fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8, color: C.ink },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', color: C.accent },
  primary: { height: 52, borderRadius: 26, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryText: { fontSize: 16, fontWeight: '700', color: C.on },
  textButton: { fontSize: 15, fontWeight: '600', color: C.accent },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  close: { fontSize: 18, fontWeight: '700', color: C.muted },
  body: { fontSize: 16, lineHeight: 24, color: C.muted },
  words: { fontSize: 18, lineHeight: 27, color: C.ink, minHeight: 120 },
  typed: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, textAlignVertical: 'top' },
  hearing: { color: C.muted },
  problem: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: '#F04438' },
  micWrap: { alignItems: 'center', gap: 12, paddingTop: 20 },
  mic: { width: 112, height: 112, borderRadius: 56, backgroundColor: MIC, alignItems: 'center', justifyContent: 'center', borderWidth: 12, borderColor: C.tint },
  micOn: { borderColor: C.plan },
  meta: { fontSize: 13, lineHeight: 19, color: C.muted },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', color: C.muted },
  group: { gap: 8 },
  item: { padding: 14, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  itemOff: { opacity: 0.55 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemTitle: { flexShrink: 1, fontSize: 15, fontWeight: '500', color: C.ink },
  when: { marginLeft: 'auto', fontSize: 13, color: C.muted },
  newTag: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: C.accent, backgroundColor: C.tint, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: C.accent, borderColor: C.accent },
  tickMark: { fontSize: 13, fontWeight: '700', color: C.on },
  editor: { gap: 8, paddingLeft: 36 },
  titleInput: { fontSize: 16, fontWeight: '700', color: C.ink, paddingVertical: 4 },
  chips: { gap: 8 },
  chip: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  chipOn: { backgroundColor: C.tint, borderColor: C.accent },
  chipText: { fontSize: 13, fontWeight: '500', color: C.ink },
});
