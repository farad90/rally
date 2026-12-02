import { useState } from 'react';
import { Link } from 'wouter';
import { t, useLocale } from '../i18n';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { DemoMatch, KnockoutDemo, LadderDemo, RoundRobinDemo, SwissDemo } from '../components/landing-demos';

type FormatId = 'knockout' | 'roundrobin' | 'ladder' | 'swiss';
const FORMATS: FormatId[] = ['knockout', 'roundrobin', 'ladder', 'swiss'];

function FormatDemo({ id }: { id: FormatId }) {
  if (id === 'knockout') return <KnockoutDemo />;
  if (id === 'roundrobin') return <RoundRobinDemo />;
  if (id === 'ladder') return <LadderDemo />;
  return <SwissDemo />;
}

/** A phone: the same draw, stacked as a mobile screen. */
function PhoneMock() {
  return (
    <div className="lp-phone" aria-hidden="true">
      <div className="lp-phone__screen">
        <div className="lp-mini-top">
          <img src="/logo.svg" alt="" className="brand-logo lp-mini-top__logo" />
          <strong>{t('w_brand')}</strong>
        </div>
        <div className="lp-phone__body">
          <span className="bracket__title lp-phone__title">{t('w_t_semifinal')}</span>
          <DemoMatch a="Ali R." b="Sara M." aSets={[6, 6]} bSets={[4, 4]} />
          <DemoMatch a="Defne A." b="Lena W." aSets={[6, 6]} bSets={[3, 4]} />
          <span className="bracket__title lp-phone__title">{t('w_t_final')}</span>
          <DemoMatch a="Ali R." b="Defne A." />
        </div>
        <div className="lp-phone__tabs">
          <i className="lp-dot lp-dot--on" />
          <i className="lp-dot" />
          <i className="lp-dot" />
          <i className="lp-dot" />
        </div>
      </div>
    </div>
  );
}

/** A desktop window: a side rail plus the whole bracket. */
function DesktopMock() {
  return (
    <div className="lp-laptop" aria-hidden="true">
      <div className="lp-laptop__screen">
        <div className="lp-laptop__rail">
          <div className="lp-mini-top">
            <img src="/logo.svg" alt="" className="brand-logo lp-mini-top__logo" />
            <strong>{t('w_brand')}</strong>
          </div>
          <i className="lp-line lp-line--on" />
          <i className="lp-line" />
          <i className="lp-line" />
          <i className="lp-line" />
        </div>
        <div className="lp-laptop__content">
          <KnockoutDemo compact />
        </div>
      </div>
      <div className="lp-laptop__base" />
    </div>
  );
}

export default function Landing() {
  useLocale(); // re-render on language change
  const [format, setFormat] = useState<FormatId>('knockout');

  const steps = [
    { n: '1', title: t('w_lp_how_1_title'), body: t('w_lp_how_1_body') },
    { n: '2', title: t('w_lp_how_2_title'), body: t('w_lp_how_2_body') },
    { n: '3', title: t('w_lp_how_3_title'), body: t('w_lp_how_3_body') },
  ];

  return (
    <div className="lp">
      <header className="lp-header">
        <Link href="/" className="lp-brand">
          <img src="/logo.svg" alt="" className="brand-logo" />
          <span>{t('w_brand')}</span>
        </Link>
        <div className="lp-header__actions">
          <LanguageSwitcher compact />
          <Link href="/login" className="btn btn--ghost btn--sm">
            {t('w_lp_cta_login')}
          </Link>
          <Link href="/signup" className="btn btn--accent btn--sm">
            {t('w_lp_cta_signup')}
          </Link>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-hero__inner">
          <span className="lp-eyebrow">{t('w_lp_eyebrow')}</span>
          <h1>{t('w_lp_hero_title')}</h1>
          <p>{t('w_lp_hero_sub')}</p>
          <div className="lp-hero__cta">
            <Link href="/signup" className="btn btn--accent">
              {t('w_lp_cta_signup')}
            </Link>
            <Link href="/login" className="btn lp-btn-light">
              {t('w_lp_cta_login')}
            </Link>
          </div>
        </div>
      </section>

      <section className="lp-section">
        <div className="lp-section__head">
          <h2>{t('w_lp_formats_title')}</h2>
          <p>{t('w_lp_formats_sub')}</p>
        </div>
        <div className="lp-tabs" role="tablist">
          {FORMATS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={format === id}
              className={format === id ? 'lp-tab lp-tab--on' : 'lp-tab'}
              onClick={() => setFormat(id)}
            >
              {t(`w_lp_f_${id}`)}
            </button>
          ))}
        </div>
        <div className="lp-format">
          <div className="lp-format__text">
            <h3>{t(`w_lp_f_${format}`)}</h3>
            <p>{t(`w_lp_f_${format}_body`)}</p>
            <span className="lp-format__for">{t(`w_lp_f_${format}_for`)}</span>
          </div>
          <div className="lp-format__demo">
            <FormatDemo id={format} />
          </div>
        </div>
      </section>

      <section className="lp-section lp-section--alt">
        <div className="lp-section__head">
          <h2>{t('w_lp_how_title')}</h2>
        </div>
        <ol className="lp-steps">
          {steps.map((s) => (
            <li key={s.n} className="lp-step">
              <span className="lp-step__n numeral">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="lp-section">
        <div className="lp-section__head">
          <h2>{t('w_lp_devices_title')}</h2>
          <p>{t('w_lp_devices_sub')}</p>
        </div>
        <div className="lp-devices">
          <figure className="lp-device lp-device--desktop">
            <DesktopMock />
            <figcaption>{t('w_lp_desktop')}</figcaption>
          </figure>
          <figure className="lp-device lp-device--phone">
            <PhoneMock />
            <figcaption>{t('w_lp_phone')}</figcaption>
          </figure>
        </div>
      </section>

      <section className="lp-final">
        <h2>{t('w_lp_cta_title')}</h2>
        <p>{t('w_lp_cta_sub')}</p>
        <Link href="/signup" className="btn btn--accent">
          {t('w_lp_cta_signup')}
        </Link>
      </section>

      <footer className="lp-footer">
        <Link href="/" className="lp-brand lp-brand--sm">
          <img src="/logo.svg" alt="" className="brand-logo" />
          <span>{t('w_brand')}</span>
        </Link>
        <span dir="ltr">my-court.ir</span>
      </footer>
    </div>
  );
}
