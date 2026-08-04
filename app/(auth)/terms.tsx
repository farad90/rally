/**
 * Terms & Privacy consent — last signup step (item 10: real ToS/Privacy
 * content, scroll-gated — the checkbox can't be checked until the user
 * has scrolled through the whole document at least once). Accepting
 * creates the real account (signupEmail/signupMobile). The OTP `code`
 * carried from app/otp.tsx was already checked for correctness/expiry
 * back on the OTP-entry screen itself (item 11, POST /auth/otp/verify) —
 * this screen's own signup call still consumes it for real, but a
 * failure here now means something else (most commonly: the identifier
 * got registered by someone else in the meantime — item 14's 409 case,
 * handled explicitly below instead of being blamed on the code).
 * `onboarded: false` on success, which app/_layout.tsx picks up and
 * routes into app/(onboarding)/.
 */
import React, { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Checkbox, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { useToastStore } from '@/store/toast';
import { ApiError } from '@/api/errors';
import { currentLocale } from '@/i18n';
import { LegalDoc, PRIVACY_POLICY, TERMS_OF_SERVICE } from '@/content/legal';
import { color, radius, space } from '@/theme/tokens';

const SCROLL_END_THRESHOLD = 32;

function LegalDocSection({ doc }: { doc: LegalDoc }) {
  const f = useFonts2();
  return (
    <View style={s.docBlock}>
      <Text style={[s.docTitle, { fontFamily: f.display }]}>{doc.title}</Text>
      <Text style={[s.docUpdated, { fontFamily: f.body }]}>{doc.updated}</Text>
      {doc.sections.map((section) => (
        <View key={section.title} style={s.sectionBlock}>
          <Text style={[s.sectionTitle, { fontFamily: f.bodyBold }]}>{section.title}</Text>
          <Text style={[s.sectionBody, { fontFamily: f.body }]}>{section.body}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Terms() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { method, identifier, code, name, password } = useLocalSearchParams<{
    method: 'email' | 'mobile'; identifier: string; code: string; name: string; password: string;
  }>();
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // Item 14 — distinct from `error`: a 409 here means the identifier is
  // already registered (the code itself was already verified back on the
  // OTP screen, item 11), not a bad code — surface the real cause with a
  // CTA to log in, instead of the old blanket "wrong code" message every
  // non-network failure used to get regardless of its actual status.
  const [identifierTaken, setIdentifierTaken] = useState(false);
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false);
  const scrolledOnce = useRef(false);
  const signupEmail = useAuthStore((s) => s.signupEmail);
  const signupMobile = useAuthStore((s) => s.signupMobile);
  const locale = currentLocale().id;
  const tos = TERMS_OF_SERVICE[locale];
  const privacy = PRIVACY_POLICY[locale];

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (scrolledOnce.current) return;
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const reachedEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - SCROLL_END_THRESHOLD;
    if (reachedEnd) {
      scrolledOnce.current = true;
      setHasScrolledToEnd(true);
    }
  };

  const onCheckboxPress = (v: boolean) => {
    if (!hasScrolledToEnd) {
      useToastStore.getState().show('terms_scroll_hint', 'error');
      return;
    }
    setAgreed(v);
  };

  const onCreate = async () => {
    if (!agreed || submitting) return;
    setSubmitting(true);
    setError(undefined);
    setIdentifierTaken(false);
    try {
      if (method === 'email') await signupEmail(identifier, name, password, code);
      else await signupMobile(identifier, name, password, code);
      // app/_layout.tsx routes to (onboarding) once status flips to 'authed'.
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        if (err.status === 409) setIdentifierTaken(true);
        else setError(t('auth_code_error'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen onScroll={onScroll} scrollEventThrottle={64}>
      <StepHeader title={t('terms_title')} onBack={() => router.back()} safeTop />
      <LegalDocSection doc={tos} />
      <LegalDocSection doc={privacy} />

      <View style={s.acceptBlock}>
        {!hasScrolledToEnd ? (
          <Text style={[s.scrollHint, { fontFamily: f.body }]}>{t('terms_scroll_hint')}</Text>
        ) : null}
        <Checkbox checked={agreed} onChange={onCheckboxPress} label={t('terms_checkbox')} />

        {identifierTaken ? (
          <View style={s.takenWrap}>
            <Text style={[s.errorText, { fontFamily: f.body }]}>{t('signup_identifier_taken_message', { identifier })}</Text>
            <Pressable
              onPress={() => router.replace({ pathname: '/login-password', params: { method } })}
              hitSlop={8}
            >
              <Text style={[s.linkText, { fontFamily: f.bodyMed }]}>{t('signup_identifier_taken_cta')}</Text>
            </Pressable>
          </View>
        ) : null}
        {error ? <Text style={[s.errorText, { fontFamily: f.body }]}>{error}</Text> : null}

        <View style={{ marginTop: space.lg }}>
          <Btn
            label={submitting ? '…' : t('terms_create_account')}
            kind={agreed && !submitting ? 'court' : 'ghost'}
            onPress={onCreate}
          />
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  docBlock: {
    backgroundColor: color.card, borderRadius: radius.card, borderWidth: 1, borderColor: color.line,
    padding: space.md, marginBottom: space.md,
  },
  docTitle: { fontSize: 18, color: color.ink, marginBottom: 2 },
  docUpdated: { fontSize: 11.5, color: color.ink3, marginBottom: space.md },
  sectionBlock: { marginBottom: space.md },
  sectionTitle: { fontSize: 13, color: color.ink, marginBottom: 4 },
  sectionBody: { fontSize: 12.5, color: color.ink2, lineHeight: 19 },
  acceptBlock: { marginTop: space.sm },
  scrollHint: { fontSize: 12, color: color.amber, marginBottom: space.sm, textAlign: 'center' },
  takenWrap: { alignItems: 'center', marginTop: space.sm, gap: space.xs },
  linkText: { fontSize: 13, color: color.court },
  errorText: { fontSize: 12.5, color: color.loss, textAlign: 'center', marginTop: space.sm },
});
