import { Link } from 'react-router-dom'
import { BRAND } from '../brand'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { useSession } from '../state/session'
import { useUi } from '../state/ui'
import { goTo } from './goTo'
import { t } from '../i18n'
import LanguagePicker from '../components/LanguagePicker'
import SoundToggle from '../components/SoundToggle'

const link = 'text-[0.88rem] text-ink/80 underline-offset-4 transition-colors hover:text-ink hover:underline'

export default function LandingHeader({ inert }: { inert: boolean }) {
  const { theme, toggleTheme } = useUi()
  const { status, session } = useSession()
  return (
    <header inert={inert} className="header-band fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-4 px-5 py-4 md:px-10 md:py-5 lg:px-14">
      <Link to="/" aria-label={t('{name} home page', { name: BRAND.name })}>
        <Logo />
      </Link>
      <nav className="hidden items-center gap-9 md:flex" aria-label={t('Page sections')}>
        <a href="#how" onClick={goTo('how')} className={link}>
          {t('How it works')}
        </a>
        <a href="#privacy" onClick={goTo('privacy')} className={link}>
          {t('Privacy')}
        </a>
        <a href="#faq" onClick={goTo('faq')} className={link}>
          {t('FAQ')}
        </a>
      </nav>
      <div className="flex items-center gap-2">
        {status === 'ready' && session ? (
          // already inside (signed in or a guest): the way back to the app is one click away
          <Link to="/app" className="btn btn-primary btn-sm">
            {t('Dashboard')}
          </Link>
        ) : (
          <Link to="/signin" className="btn btn-ghost btn-sm">
            {t('Sign in')}
          </Link>
        )}
        <SoundToggle />
        <LanguagePicker compact />
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </div>
    </header>
  )
}
