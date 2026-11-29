import { useState } from 'react';
import { FiGlobe } from 'react-icons/fi';
import { LOCALES, LOCALE_IDS, setLocale, t, useLocale, type LocaleId } from '../i18n';
import { useAuthStore } from '../store/auth';

/** Language picker. Persists locally always; when signed in, also saves to
 *  the account (PATCH /me { locale }) so the choice follows the user. */
export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const saveLocale = useAuthStore((s) => s.saveLocale);

  async function pick(id: LocaleId) {
    setOpen(false);
    if (id === locale.id) return;
    await setLocale(id);
    void saveLocale(id);
  }

  return (
    <div className="lang-switcher">
      <button
        type="button"
        className={compact ? 'lang-switcher__btn lang-switcher__btn--compact' : 'lang-switcher__btn'}
        onClick={() => setOpen((v) => !v)}
        aria-label={t('w_language')}
        aria-expanded={open}
      >
        <FiGlobe size={16} />
        <span>{locale.code}</span>
      </button>
      {open && (
        <>
          <div className="popover-backdrop" onClick={() => setOpen(false)} />
          <ul className="lang-switcher__menu" role="listbox">
            {LOCALE_IDS.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={id === locale.id}
                  className={`lang-switcher__item${id === locale.id ? ' lang-switcher__item--active' : ''}`}
                  onClick={() => pick(id)}
                >
                  {LOCALES[id].label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
