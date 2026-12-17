import * as AppleAuthentication from 'expo-apple-authentication';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PRIVACY_URL, TERMS_URL } from '@/constants/brand';
import { copy } from '@/copy';
import { OB_BLUE, OB_INK, OB_MUTED, ObCta, ObGlow, ObIntroDemo, ObPop, Sky } from '@/frost/ui';
import { useAuth } from '@/lib/auth';
import {
  CODE_MAX,
  longEnough,
  normaliseCode,
  readCodeError,
  readSendError,
  RESEND_COOLDOWN_SECONDS,
} from '@/lib/otp.ts';
import { isSupabaseConfigured } from '@/lib/supabase';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sayWhy(message: string): string {
  const problem = readCodeError(message);
  if (problem === 'expired') return copy.auth.codeExpired;
  if (problem === 'wrong') return copy.auth.codeWrong;
  return message;
}

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { signInWithEmail, verifyEmailCode, signInWithApple, signInWithPassword } = useAuth();
  // Both are the same sign-in underneath: a new account is made on first use.
  // Only the words differ, so nobody has to know which one they are to get in.
  const { first } = useLocalSearchParams<{ first?: string }>();
  const [firstTime, setFirstTime] = useState(first === '1');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [password, setPassword] = useState('');
  const [withPassword, setWithPassword] = useState(false);
  const [emailChosen, setEmailChosen] = useState(false);
  /**
   * Seconds until another code may be asked for.
   *
   * The provider refuses two in quick succession, and refuses quietly enough
   * that a second tap can look exactly like a working one. Counting down in
   * the open is better than finding out by being ignored.
   */
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    void AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  // Apple first, email one tap behind it. Without Apple, email is the only way in.
  const showEmail = emailChosen || !appleAvailable;

  const sendLink = async () => {
    const trimmed = email.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError(copy.auth.invalidEmail);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signInWithEmail(trimmed);
      setSentTo(trimmed);
      setCode('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (e) {
      const problem = readSendError(e instanceof Error ? e.message : '');
      if (problem.kind === 'too-soon') {
        // Being refused a second code almost always means a first one is
        // already sitting in their inbox. Showing the error and nothing else
        // strands someone who has the thing they need — so go to the code
        // screen anyway and say why no new one is coming.
        setSentTo(trimmed);
        setCode('');
        setNotice(copy.auth.tooSoon(problem.seconds));
        setCooldown(problem.seconds);
      } else {
        setError(e instanceof Error ? e.message : copy.auth.genericError);
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!sentTo || cooldown > 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signInWithEmail(sentTo);
      setCode('');
      setNotice(copy.auth.resent);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (e) {
      const problem = readSendError(e instanceof Error ? e.message : '');
      if (problem.kind === 'too-soon') {
        // Not an error they caused, and the code they already have still
        // works — say that rather than showing them a failure.
        setNotice(copy.auth.tooSoon(problem.seconds));
        setCooldown(problem.seconds);
      } else {
        setError(e instanceof Error ? e.message : copy.auth.genericError);
      }
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (value: string) => {
    if (!sentTo) return;
    if (!longEnough(value)) {
      setError(copy.auth.codeTooShort);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await verifyEmailCode(sentTo, value);
      // The provider picks the session up; the router moves us on.
    } catch (e) {
      setError(e instanceof Error ? sayWhy(e.message) : copy.auth.genericError);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Digits only. It used to sign in by itself the moment a sixth digit landed,
   * which is lovely for a six-digit code and breaks an eight-digit one: it
   * submits two digits early, every time. Since the real length is a server
   * setting, there is nothing safe to count to — so the code goes when it is
   * sent, by the keyboard's go key or the button.
   */
  const onCodeChange = (raw: string) => {
    setCode(normaliseCode(raw));
    if (error) setError(null);
  };

  const signInPassword = async () => {
    const trimmed = email.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError(copy.auth.invalidEmail);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signInWithPassword(trimmed, password);
      // The provider picks the session up; the router moves us on.
    } catch (e) {
      // Supabase says "Invalid login credentials", which is true and unhelpful.
      const message = e instanceof Error ? e.message : '';
      setError(/invalid login/i.test(message) ? copy.auth.wrongPassword : message || copy.auth.genericError);
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const signInApple = async () => {
    setError(null);
    try {
      await signInWithApple();
    } catch (e) {
      // The sheet being dismissed is not an error worth showing.
      if (e instanceof Error && 'code' in e && e.code === 'ERR_REQUEST_CANCELED') return;
      // Everything else Apple raises is a Swift exception whose message names a
      // file and a line number. That is for us, not for whoever is holding the
      // phone — and it is what a reviewer sees on a device with no Apple
      // account signed in. Say something true and useful instead, and leave
      // the original in the log.
      console.warn('Sign in with Apple failed', e);
      setError(copy.auth.appleFailed);
    }
  };

  // A text field on the white sheet.
  const input = (label: string, props: TextInputProps) => (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput placeholderTextColor="#9AA0AC" {...props} style={[st.input, props.style]} />
    </View>
  );
  const link = (label: string, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} hitSlop={8} style={({ pressed }) => [st.linkBtn, (pressed || disabled) && { opacity: 0.5 }]}>
      <Text style={st.link}>{label}</Text>
    </Pressable>
  );
  const typing = showEmail || sentTo !== null;

  // Frost (Dec 16 sim): the blocks on the photo, the choice on a white sheet. Same sign-in calls as before.
  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <Sky />
      <ObGlow color={OB_BLUE} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top }}>
          <View style={{ flex: 1, justifyContent: 'center', minHeight: typing ? 40 : 260 }}>{!typing && <ObIntroDemo small />}</View>
          <ObPop delay={150} from={80} style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}>
            <View style={st.grabber} />
            <Text style={st.title}>{firstTime ? 'Start your plan' : 'Welcome back'}</Text>
            <Text style={st.sub}>{firstTime ? 'Sign in so your plan is saved and here tomorrow.' : 'Sign in to pick up your day.'}</Text>

            {!isSupabaseConfigured ? (
              <Text style={st.sub}>{copy.auth.notConfigured}</Text>
            ) : sentTo ? (
              <View style={st.form}>
                <Text style={st.body}>{copy.auth.codeSent(sentTo)}</Text>
                {input(copy.auth.codeLabel, {
                  placeholder: copy.auth.codePlaceholder, value: code, onChangeText: onCodeChange, autoFocus: true, autoComplete: 'one-time-code',
                  textContentType: 'oneTimeCode', inputMode: 'numeric', keyboardType: 'number-pad', returnKeyType: 'go', maxLength: CODE_MAX,
                  onSubmitEditing: () => void submitCode(code), editable: !busy, style: st.code,
                })}
                <ObCta label={busy ? copy.auth.verifying : copy.auth.verify} disabled={busy} onPress={() => void submitCode(code)} />
                <Text style={st.hint}>{copy.auth.linkAlsoWorks}</Text>
                {link(cooldown > 0 ? copy.auth.resendIn(cooldown) : copy.auth.resend, resend, cooldown > 0 || busy)}
                {link(copy.auth.useAnotherEmail, () => { setSentTo(null); setEmail(''); setCode(''); setError(null); setNotice(null); })}
              </View>
            ) : (
              <View style={st.form}>
                {appleAvailable && !showEmail && (
                  <AppleAuthentication.AppleAuthenticationButton
                    key={firstTime ? 'up' : 'in'}
                    buttonType={firstTime ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={28}
                    style={{ height: 56 }}
                    onPress={signInApple}
                  />
                )}
                {!showEmail && (
                  <ObCta label={firstTime ? 'Continue with email' : copy.auth.emailMeCode} bg="#FFFFFF" fg={OB_INK} onPress={() => setEmailChosen(true)} style={{ borderWidth: 1.5, borderColor: '#D5D9E1' }} />
                )}
                {!showEmail && !firstTime && link(copy.auth.useMyPassword, () => { setWithPassword(true); setEmailChosen(true); })}

                {showEmail && (
                  <>
                    {input(copy.auth.emailLabel, {
                      placeholder: copy.auth.emailPlaceholder, value: email, onChangeText: setEmail, autoCapitalize: 'none', autoComplete: 'email',
                      autoCorrect: false, inputMode: 'email', keyboardType: 'email-address', returnKeyType: 'go', onSubmitEditing: sendLink, editable: !busy, autoFocus: emailChosen,
                    })}
                    {withPassword && !firstTime && input(copy.auth.passwordLabel, {
                      placeholder: copy.auth.passwordPlaceholder, value: password, onChangeText: setPassword, secureTextEntry: true, autoCapitalize: 'none',
                      autoComplete: 'current-password', textContentType: 'password', returnKeyType: 'go', onSubmitEditing: signInPassword, editable: !busy,
                    })}
                    <ObCta
                      label={withPassword && !firstTime ? (busy ? copy.auth.verifying : copy.auth.signIn) : busy ? copy.auth.sending : copy.auth.sendLink}
                      disabled={busy}
                      onPress={withPassword && !firstTime ? signInPassword : sendLink}
                    />
                    {/* Quiet on purpose: a password is only a way back into an account that already has one. */}
                    {!firstTime && link(withPassword ? copy.auth.useCode : copy.auth.usePassword, () => { setWithPassword(!withPassword); setPassword(''); setError(null); }, busy)}
                    {withPassword && !firstTime && link(copy.auth.forgotPassword, () => router.push('/reset-password'), busy)}
                    {appleAvailable && link('Back', () => { setEmailChosen(false); setWithPassword(false); setError(null); }, busy)}
                  </>
                )}
              </View>
            )}

            {notice && !error && <Text style={st.notice} accessibilityLiveRegion="polite">{notice}</Text>}
            {error && <Text style={st.error} accessibilityLiveRegion="polite">{error}</Text>}

            {!sentTo && isSupabaseConfigured && (
              <Pressable accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', paddingTop: 16 }}
                onPress={() => { setFirstTime(!firstTime); setEmailChosen(false); setWithPassword(false); setPassword(''); setError(null); }}>
                <Text style={st.switchAsk}>{firstTime ? copy.auth.alreadyUser : copy.auth.firstTime} <Text style={st.switchGo}>{firstTime ? copy.auth.signInHere : copy.auth.startHere}</Text></Text>
              </Pressable>
            )}
            <Text style={st.fine}>
              By continuing you agree to the <Text style={st.fineLink} onPress={() => void Linking.openURL(TERMS_URL)}>Terms</Text> and <Text style={st.fineLink} onPress={() => void Linking.openURL(PRIVACY_URL)}>Privacy Policy</Text>.
            </Text>
          </ObPop>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = StyleSheet.create({
  sheet: { backgroundColor: '#F4F6FA', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 24, paddingTop: 10 },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5D9E1', alignSelf: 'center', marginBottom: 18 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6, color: OB_INK, textAlign: 'center' },
  sub: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: OB_MUTED, textAlign: 'center', marginTop: 8, marginBottom: 20 },
  form: { gap: 12 },
  body: { fontSize: 15, lineHeight: 21, color: OB_INK },
  label: { fontSize: 13, fontWeight: '700', color: OB_MUTED, marginLeft: 4 },
  input: { height: 52, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#E3E6EC', paddingHorizontal: 16, fontSize: 17, color: OB_INK },
  code: { fontSize: 26, fontWeight: '700', letterSpacing: 10, textAlign: 'center' },
  hint: { fontSize: 13, color: '#8A90A0', textAlign: 'center' },
  linkBtn: { alignSelf: 'center', paddingVertical: 4 },
  link: { fontSize: 15, fontWeight: '700', color: OB_BLUE },
  notice: { fontSize: 14, lineHeight: 20, color: OB_MUTED, textAlign: 'center', marginTop: 12 },
  error: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: '#D92D20', textAlign: 'center', marginTop: 12 },
  switchAsk: { fontSize: 15, color: OB_MUTED, textAlign: 'center' },
  switchGo: { fontWeight: '800', color: OB_INK },
  fine: { fontSize: 12, lineHeight: 17, color: '#8A90A0', textAlign: 'center', marginTop: 14 },
  fineLink: { fontWeight: '700', color: OB_MUTED },
});
