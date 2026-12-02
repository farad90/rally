import type { StringTable } from './strings/types';
import { core } from './strings/core';
import { community } from './strings/community';
import { play } from './strings/play';
import { profile } from './strings/profile';
import { social } from './strings/social';
import { cards } from './strings/cards';
import { tournament } from './strings/tournament';
import { landing } from './strings/landing';

/** All web-only strings, one table per domain. Add a new table file and
 *  list it here; every key must carry all five locales (enforced by Tr). */
const tables: StringTable[] = [core, community, play, profile, social, cards, tournament, landing];

type LocaleKey = 'fa' | 'en' | 'ar' | 'tr' | 'de';

function pick(locale: LocaleKey): Record<string, string> {
  const out: Record<string, string> = {};
  for (const table of tables) {
    for (const [key, tr] of Object.entries(table)) {
      if (key in out) throw new Error(`Duplicate i18n key: ${key}`);
      out[key] = tr[locale];
    }
  }
  return out;
}

export const webStrings: Record<LocaleKey, Record<string, string>> = {
  fa: pick('fa'),
  en: pick('en'),
  ar: pick('ar'),
  tr: pick('tr'),
  de: pick('de'),
};
