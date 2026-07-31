/**
 * Onboarding step 2/4 — city. B8 (Roadmap V2): was a plain, unvalidated
 * free-text field with no suggestions at all. Now backed by a curated
 * static city list (src/data/cities.ts) — no geocoding vendor, per the
 * user-confirmed geo strategy (Explore's "nearby" is a same-city string
 * match, not real lat/lng distance). Picking a suggestion stores its exact
 * spelling so two users in the same city actually match; freehand text is
 * still allowed (for a city not in the curated list) and gets trimmed/
 * whitespace-normalized on submit so at least accidental spacing doesn't
 * silently break the match.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Screen, ScreenTitle, StepDots, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useOnboardingDraft } from '@/components/onboarding';
import { currentLocale } from '@/i18n';
import { CITIES } from '@/data/cities';
import { color, radius, shadow, space } from '@/theme/tokens';

function normalizeCity(v: string): string {
  return v.trim().replace(/\s+/g, ' ');
}

export default function OnboardingCity() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const city = useOnboardingDraft((s) => s.city);
  const setCity = useOnboardingDraft((s) => s.setCity);
  const [touched, setTouched] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const tag = currentLocale().tag;

  const q = city.trim();
  const suggestions = showSuggestions && q.length >= 1
    ? CITIES.filter((c) => c.toLocaleLowerCase(tag).includes(q.toLocaleLowerCase(tag)) && c !== q).slice(0, 6)
    : [];

  const pick = (c: string) => {
    setCity(c);
    setShowSuggestions(false);
  };

  const onNext = () => {
    setTouched(true);
    const normalized = normalizeCity(city);
    if (!normalized) return;
    if (normalized !== city) setCity(normalized);
    router.push('/photo');
  };

  return (
    <Screen>
      <StepHeader onBack={() => router.back()} safeTop />
      <StepDots count={4} active={1} />
      <ScreenTitle>{t('onboarding_city_title')}</ScreenTitle>
      <Text style={{ fontSize: 13, color: color.ink2, marginTop: space.xs }}>{t('onboarding_city_hint')}</Text>
      <View style={{ marginTop: space.lg }}>
        <TextField
          value={city}
          onChangeText={(v) => { setCity(v); setShowSuggestions(true); }}
          placeholder={t('onboarding_city_placeholder')}
          error={touched && !city.trim() ? t('onboarding_city_error') : undefined}
        />
        {suggestions.length > 0 ? (
          <View style={[{ marginTop: space.xs, backgroundColor: color.card, borderRadius: radius.card, overflow: 'hidden' }, shadow.card]}>
            {suggestions.map((c) => (
              <Pressable
                key={c}
                onPress={() => pick(c)}
                style={{ paddingVertical: 12, paddingHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: color.line }}
                accessibilityRole="button"
                accessibilityLabel={c}
              >
                <Text style={{ fontSize: 14, color: color.ink, fontFamily: f.body }}>{c}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <Btn label={t('onboarding_next')} kind={city.trim() ? 'court' : 'ghost'} onPress={onNext} />
    </Screen>
  );
}
