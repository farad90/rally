/**
 * v2.3 §3 — headless PDF-capture target for the bot's charter-rendering
 * worker (bot/'s Puppeteer navigates here directly, no Rally session —
 * see app/_layout.tsx's card-render/charter-render bypass). No tab bar,
 * no TopBar: just CharterDocument (src/components/charter.tsx) fed real
 * data from GET /competitions/:id/charter, printed via page.pdf() instead
 * of screenshotted (a multi-page document, not a card image).
 *
 * `?locale=` (optional — the bot always passes the community's
 * groupLanguage explicitly) switches every section/field label; UGC
 * (competition/community name) is never localized regardless. Same
 * `window.__RALLY_CARD_READY__` signal as card-render — the bot's worker
 * doesn't care which route set it, only that it's true before it acts.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { CharterData } from '@/api/types';
import { CharterDocument } from '@/components/charter';
import { color, space } from '@/theme/tokens';
import i18n, { applyLocaleDirection, LOCALES, LocaleId } from '@/i18n';

declare global {
  interface Window { __RALLY_CARD_READY__?: boolean }
}

export default function CharterRender() {
  const { competitionId, locale } = useLocalSearchParams<{ competitionId: string; locale?: string }>();
  const [data, setData] = useState<CharterData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (locale && (Object.keys(LOCALES) as LocaleId[]).includes(locale as LocaleId)) {
      i18n.changeLanguage(locale);
      // On web, layout mirroring is driven by the DOM's own `dir`
      // attribute, not I18nManager (see src/i18n/index.ts's
      // applyLocaleDirection doc comment) — without this, a fa/ar charter
      // would render fully LTR despite every string being correctly
      // translated, same bug the card-render route still carries.
      applyLocaleDirection(locale as LocaleId);
    }
  }, [locale]);

  useEffect(() => {
    apiFetch<CharterData>(`/competitions/${competitionId}/charter`, { auth: false, toastOnNetworkError: false })
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'network_error'));
  }, [competitionId]);

  useEffect(() => {
    if (!data) return;
    // Fires after the committed DOM has painted — see card-render's
    // identical comment for why this isn't an rAF/timeout.
    window.__RALLY_CARD_READY__ = true;
  }, [data]);

  if (error) return <View testID="charter-render-error" style={s.wrap} />;
  if (!data) return <View testID="charter-render-loading" style={s.wrap} />;

  return (
    <View style={s.wrap}>
      <CharterDocument data={data} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: color.paper, padding: space.xl },
});
