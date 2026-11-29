/** One entry = one key with ALL five locales. The type makes a missing
 *  locale a compile error — never a silent fallback. */
export interface Tr {
  fa: string;
  en: string;
  ar: string;
  tr: string;
  de: string;
}
export type StringTable = Record<string, Tr>;
