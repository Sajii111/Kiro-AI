import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { HandProfile } from '../api/types'
import HandConstellation from '../components/palm/HandConstellation'
import PlanetAvatar from '../components/ui/PlanetAvatar'
import Icon from '../components/ui/icons'
import Spinner from '../components/ui/Spinner'
import { greeting, plural, relativeDay } from '../lib/format'
import { useData } from '../state/data'
import { useSession } from '../state/session'
import { CreateProfileModal, DeleteProfileModal, RenameProfileModal } from './ProfileModals'
import { t } from '../i18n'

/** Set once a profile was entered in this tab, so a person who comes back to choose is not sent straight in again. */
const CHOSE_KEY = 'kiro-chose-profile'

function chose(): boolean {
  try {
    return sessionStorage.getItem(CHOSE_KEY) === '1'
  } catch {
    return false
  }
}

function markChosen() {
  try {
    sessionStorage.setItem(CHOSE_KEY, '1')
  } catch {
    /* private browsing */
  }
}

function ProfileTile({ index, profile, canLock, opening, onEnter, onRename, onDelete }: { index: number; profile: HandProfile; canLock: boolean; opening: boolean; onEnter: () => void; onRename: () => void; onDelete: () => void }) {
  const locked = profile.locked
  const [lit, setLit] = useState(false)
  return (
    <li
      className="card group relative flex min-h-[27rem] flex-col overflow-hidden p-6 transition-[border-color,box-shadow,transform] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:border-accent/60 hover:shadow-[0_30px_80px_-40px_var(--accent)]"
      onMouseEnter={() => setLit(true)}
      onMouseLeave={() => setLit(false)}
      onFocus={() => setLit(true)}
      onBlur={() => setLit(false)}
    >
      {/* the whole tile goes into the profile (a stretched button); the small actions sit above it */}
      <div className="flex items-center justify-between font-mono text-[0.66rem] uppercase tracking-[0.12em] text-muted">
        <span className="tabular">{String(index + 1).padStart(2, '0')}</span>
        {profile.lock && (
          <span className={`inline-flex items-center gap-1.5 ${locked ? 'text-gold-ink' : 'text-detected'}`}>
            <Icon name="shield" size={12} /> {locked ? t('Locked with a palm') : t('Palm lock on, unlocked here')}
          </span>
        )}
      </div>
      <div className="relative -mx-2 mt-2 flex-1">
        <HandConstellation seed={profile.id} lit={lit} className="absolute inset-0 h-full w-full" />
        <span className="absolute bottom-1 left-1">
          <PlanetAvatar seed={profile.id} size={52} />
        </span>
      </div>
      <button
        type="button"
        onClick={onEnter}
        className="mt-4 text-left after:absolute after:inset-0 after:rounded-[inherit] after:content-['']"
        aria-label={locked ? t('Unlock {name} with the palm', { name: profile.name }) : t('Open {name}', { name: profile.name })}
      >
        <span className="block font-display text-[2.1rem] leading-none">{profile.name}</span>
        <span className="mt-2 block text-sm text-muted">
          {profile.owner === 'self' ? t('My hands') : t('Shared with permission')}
          {' · '}
          {locked
            ? t('Locked with the {side} palm', { side: profile.lock?.side ?? '' })
            : profile.readingCount === 0
              ? t('No readings yet')
              : t('{0} · latest {1}', { '0': plural(profile.readingCount, 'reading'), '1': profile.lastReadingAt ? relativeDay(profile.lastReadingAt) : '' })}
        </span>
      </button>
      <div className="relative z-10 mt-5 flex items-center justify-between border-t rule pt-4">
        <span className={`btn btn-sm pointer-events-none ${locked ? 'btn-primary' : 'btn-ghost'}`} aria-hidden="true">
          {opening ? <Spinner /> : <Icon name={locked ? 'shield' : 'arrow-right'} size={15} />} {locked ? t('Unlock with palm') : t('Open')}
        </span>
        <span className="flex gap-1">
          {canLock && !locked && (
            <Link
              to={`/app/lock/${profile.id}`}
              aria-label={profile.lock ? t('Replace the palm lock of {name}', { name: profile.name }) : t('Lock {name} with a palm', { name: profile.name })}
              title={profile.lock ? t('Replace the palm lock') : t('Lock with a palm')}
              className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
            >
              <Icon name="shield" size={16} />
            </Link>
          )}
          {!locked && (
            <button type="button" onClick={onRename} aria-label={t('Rename {name}', { name: profile.name })} title={t('Rename')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink">
              <Icon name="pencil" size={16} />
            </button>
          )}
          <button type="button" onClick={onDelete} aria-label={t('Delete {name}', { name: profile.name })} title={t('Delete')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-danger/10 hover:text-danger">
            <Icon name="trash" size={16} />
          </button>
        </span>
      </div>
    </li>
  )
}

/**
 * The first screen of the app: whose palms? Each hand profile is a tile. Choosing one goes inside it (after the palm, when
 * it is locked), and everything from then on (home, new reading, chat, history) is that profile's. With a single profile
 * that has no lock, the app goes straight in.
 */
export default function ProfilePicker() {
  const { session } = useSession()
  const { profiles, profilesError, openingId, setActiveProfileId, refresh } = useData()
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<HandProfile | null>(null)
  const [deleting, setDeleting] = useState<HandProfile | null>(null)
  const [loadingSamples, setLoadingSamples] = useState(false)
  const name = session?.kind === 'user' ? session.user.displayName : null
  const demo = api.demo

  const enter = (p: HandProfile) => {
    markChosen()
    setActiveProfileId(p.id)
  }

  // one profile, no lock, first time in this tab: there is nothing to choose, so go straight in
  useEffect(() => {
    if (profiles && profiles.length === 1 && !profiles[0].locked && !chose()) {
      markChosen()
      setActiveProfileId(profiles[0].id)
    }
  }, [profiles, setActiveProfileId])

  const loadSamples = async () => {
    if (!demo) return
    setLoadingSamples(true)
    await demo.loadSamples()
    refresh()
    setLoadingSamples(false)
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-6 border-b rule pb-8 md:flex-row md:items-end md:justify-between">
        <h1 className="text-balance font-display text-[clamp(2.8rem,7vw,6.2rem)] font-light leading-[0.95]">{t("Whose palms today?")}</h1>
        <div className="max-w-sm md:pb-2 md:text-right">
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.12em] text-gold-ink">{session?.kind === 'guest' ? t("Guest session") : name ? `${greeting()}, ${name}` : greeting()}</p>
          <p className="mt-2 text-muted">{t("Choose a hand profile to go inside it. A locked profile opens with its palm.")}</p>
        </div>
      </header>

      {profilesError && (
        <p role="alert" className="flex items-center justify-center gap-2 text-sm text-danger">
          <Icon name="alert" /> {profilesError}
        </p>
      )}

      {profiles === null ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card h-[27rem] animate-pulse bg-ink/5" />
          ))}
        </div>
      ) : profiles.length === 0 ? (
        <div className="card relative mx-auto flex max-w-3xl flex-col items-center gap-5 overflow-hidden px-8 py-14 text-center">
          <HandConstellation seed="first-profile" lit className="pointer-events-none absolute -right-10 -top-6 h-72 w-72 opacity-40" />
          <h2 className="relative font-display text-4xl font-light">{t("Start with a hand profile")}</h2>
          <p className="text-muted">{t("A profile is one person’s pair of hands: yours, or someone who has said yes. Each has its own readings and chats, so nothing gets mixed up.")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
              <Icon name="plus" size={16} /> {t("Create a profile")}
            </button>
            {demo && (
              <button type="button" onClick={loadSamples} disabled={loadingSamples} className="btn btn-ghost">
                {loadingSamples && <Spinner />} {t("Load sample profiles")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {profiles.map((p, i) => (
            <ProfileTile key={p.id} index={i} profile={p} canLock={session?.kind === 'user'} opening={openingId === p.id} onEnter={() => enter(p)} onRename={() => setRenaming(p)} onDelete={() => setDeleting(p)} />
          ))}
          <li>
            <button type="button" onClick={() => setCreating(true)} className="group flex h-full min-h-[27rem] w-full flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-ink/25 p-6 text-muted transition-colors duration-500 hover:border-accent hover:text-ink">
              <span className="grid h-16 w-16 place-items-center rounded-full border border-ink/20 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:rotate-90">
                <Icon name="plus" size={24} />
              </span>
              <span className="font-display text-2xl italic">{t("Add a profile")}</span>
            </button>
          </li>
        </ul>
      )}

      <CreateProfileModal open={creating} onClose={() => setCreating(false)} onCreated={() => markChosen()} />
      <RenameProfileModal profile={renaming} onClose={() => setRenaming(null)} />
      <DeleteProfileModal profile={deleting} onClose={() => setDeleting(null)} />
    </div>
  )
}
