import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { BrandMark } from '@/components/BrandHeader';
import { PrimaryButton } from '@/components/Button';
import { Field } from '@/components/Field';
import { Body, Display, Screen } from '@/components/Screen';
import { copy } from '@/copy';
import { useStyles } from '@/lib/appearance';
import { goBack } from '@/lib/back';
import { messageFrom } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { alpha, fonts, habitColors, radii, spacing, type Palette } from '@/theme';

const MIN_PASSWORD = 8;

/**
 * Forgotten password, in two steps on one screen.
 *
 * A code rather than a link, to match how signing in already works here. A
 * recovery link has to come back into the app through a deep link, and a link
 * that opens the wrong place — a browser, the App Store, nothing at all — is a
 * person locked out of their own account with no second route.
 *
 * The code path reuses machinery that is already proven in this app.
 */
export default function ResetPasswordScreen() {
  const styles = useStyles(makeStyles);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sendCode = async () => {
    const address = email.trim().toLowerCase();
    setError(null);
    if (!address.includes('@')) {
      setError(copy.account.badEmail);
      return;
    }
    setBusy(true);
    try {
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(address);
      // Deliberately not surfaced. Supabase reports whether the address is
      // known, and repeating that turns this screen into a way to ask which
      // emails have accounts here.
      if (sendError) console.warn('reset email', sendError.message);
      setCodeSent(true);
      setNote(copy.reset.sent(address));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setError(null);
    if (password.length < MIN_PASSWORD) {
      setError(copy.account.passwordTooShort);
      return;
    }
    setBusy(true);
    try {
      // The code is exchanged for a session first; without one there is
      // nothing to attach a new password to.
      const { error: otpError } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: 'recovery',
      });
      if (otpError) throw otpError;

      const { error: saveError } = await supabase.auth.updateUser({ password });
      if (saveError) throw saveError;

      // Already signed in by the exchange above, so there is nowhere to send
      // them but in.
      router.replace('/my-day');
    } catch (e) {
      setError(messageFrom(e, copy.reset.failed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen color={habitColors[0]} underDock={false}>
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <BrandMark />
          <View style={styles.topRow}>
            <Pressable accessibilityRole="button" onPress={() => goBack()} style={styles.pill}>
              <Text style={styles.pillText}>{copy.newHabit.cancel}</Text>
            </Pressable>
          </View>

          <View style={styles.head}>
            <Display size={52} line={46}>{copy.reset.title}</Display>
            <Body>{copy.reset.blurb}</Body>
          </View>

          {/* Each step is its own surface, so the screen shows what it is
              asking for rather than two bare fields floating in a page that is
              two-thirds empty. */}
          <View style={styles.card}>
            <Text style={styles.label}>{copy.reset.step1Label}</Text>
            <Field
              label={copy.reset.emailLabel}
              placeholder={copy.auth.emailPlaceholder}
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (error) setError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              editable={!busy && !codeSent}
            />
            {note !== null ? (
              <Text style={styles.note} accessibilityLiveRegion="polite">
                {note}
              </Text>
            ) : (
              <Text style={styles.hint}>{copy.reset.needInbox}</Text>
            )}
          </View>

          {codeSent && (
            <View style={styles.card}>
              <Text style={styles.label}>{copy.reset.step2Label}</Text>
              <Field
                label={copy.reset.codeLabel}
                placeholder={copy.reset.codePlaceholder}
                value={code}
                onChangeText={(text) => {
                  setCode(text);
                  if (error) setError(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                maxLength={6}
                editable={!busy}
              />
              <Field
                label={copy.reset.newPassword}
                placeholder={copy.reset.newPasswordPlaceholder}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (error) setError(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                textContentType="newPassword"
                editable={!busy}
              />
            </View>
          )}

          {error !== null && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}

          <PrimaryButton
            label={
              busy
                ? codeSent
                  ? copy.reset.saving
                  : copy.reset.sending
                : codeSent
                  ? copy.reset.save
                  : copy.reset.send
            }
            busy={busy}
            onPress={() => void (codeSent ? save() : sendCode())}
          />
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => ({
  fill: { flex: 1 },
  body: { gap: spacing.md, paddingBottom: spacing.xxl },
  topRow: { flexDirection: 'row', paddingBottom: spacing.sm },
  pill: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radii.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.overlay, 0.06),
  },
  pillText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.text },
  head: { gap: spacing.md, paddingTop: spacing.xl },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.overlay, 0.04),
  },
  label: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textFaint,
  },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.textFaint },
  note: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.success },
  error: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: habitColors[1] },
}) as const;
