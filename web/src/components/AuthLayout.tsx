import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { t } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Sign-in / sign-up shell: a photo taking two thirds of the screen and the
 *  form taking the last third (stacked on narrow screens). Direction-aware —
 *  the photo sits at the start edge, so it mirrors under RTL by itself. */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="auth-split">
      <aside className="auth-split__hero">
        <Link href="/" className="auth-split__brand">
          <img src="/logo.svg" alt="" className="auth-split__logo" />
          <span>{t('w_brand')}</span>
        </Link>
        <div className="auth-split__copy">
          <h1>{t('w_auth_hero_title')}</h1>
          <p>{t('w_auth_hero_sub')}</p>
        </div>
      </aside>
      <section className="auth-split__form">
        <div className="auth-split__lang">
          <LanguageSwitcher compact />
        </div>
        <div className="auth-split__panel">
          <div className="auth-split__head">
            <img src="/logo.svg" alt="" className="brand-logo auth-split__mark" />
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {children}
        </div>
      </section>
    </div>
  );
}
