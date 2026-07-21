/**
 * Rally design tokens — single source of truth for the whole app.
 * Mirrors rally-ux-ui-system.md §4. New tokens get APPENDED here;
 * never create per-domain token files.
 */

export const color = {
  ink: '#141A1F',
  ink2: '#5C666E',
  ink3: '#98A1A8',
  paper: '#F3F4F1',
  card: '#FFFFFF',
  line: '#E6E8E3',
  court: '#0E5F4B',
  courtSoft: '#E3EFEA',
  ball: '#D8F24B',
  win: '#178A4C',
  winSoft: '#E4F4EA',
  loss: '#D24040',
  lossSoft: '#FBEAEA',
  amber: '#B97E17',
  amberSoft: '#F9F0DC',
  white: '#FFFFFF',
  /** Coach role chip — teal family, distinct from amber organizer chips
   *  (docs/rally-coach-architecture-v2.1.md §1). */
  teal: '#0F7A72',
  tealSoft: '#E1F2F0',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { card: 18, btn: 12, chip: 999, tag: 5, module: 14 } as const;

export const shadow = {
  card: {
    shadowColor: color.ink,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  lift: {
    shadowColor: color.ink,
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
} as const;

/** Script-aware font stacks. Arabic-script locales (fa, ar) use Vazirmatn
 *  for BOTH display and body; data/scores stay IBM Plex Mono everywhere. */
export type Script = 'latin' | 'arabic';

export const fontsFor = (script: Script) =>
  script === 'arabic'
    ? {
        display: 'Vazirmatn_800ExtraBold',
        displayMed: 'Vazirmatn_700Bold',
        body: 'Vazirmatn_400Regular',
        bodyMed: 'Vazirmatn_500Medium',
        bodyBold: 'Vazirmatn_700Bold',
        mono: 'IBMPlexMono_600SemiBold',
      }
    : {
        display: 'Archivo_800ExtraBold',
        displayMed: 'Archivo_700Bold',
        body: 'Inter_400Regular',
        bodyMed: 'Inter_500Medium',
        bodyBold: 'Inter_700Bold',
        mono: 'IBMPlexMono_600SemiBold',
      };

export const type = {
  screenTitle: 24,
  cardTitle: 15,
  body: 14,
  meta: 12,
  micro: 10.5,
  tab: 10,
} as const;
