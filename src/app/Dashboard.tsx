import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { HandProfile, ReadingSummary } from '../api/types'
import StatusDot from '../components/StatusDot'
import HandConstellation from '../components/palm/HandConstellation'
import PlanetAvatar from '../components/ui/PlanetAvatar'
import Icon from '../components/ui/icons'
import { formatDate, greeting, plural } from '../lib/format'
import { useResource } from '../lib/useResource'
import { useData } from '../state/data'
import { useSession } from '../state/session'
import { RenameProfileModal } from './ProfileModals'
import { headlineText } from '../lib/readings'
import { t } from '../i18n'

// Inside one hand profile: its home. Its readings, newest first, and the way to everything else for this profile.
// (Choosing a profile happens before this, on the profile picker: see ProfilePicker.tsx.)

function ReadingRow({ reading, index }: { reading: ReadingSummary; index: number }) {
  const when = formatDate(reading.createdAt)
  return (
    // the whole row opens the reading (a stretched link); the Chat button sits above it and has its own target
    <li className="group relative grid grid-cols-[2.2rem_1fr_auto] items-center gap-x-4 gap-y-3 border-b rule px-2 py-5 transition-colors duration-500 hover:bg-ink/[0.03] md:grid-cols-[2.6rem_1fr_auto_auto_auto] md:gap-x-8 md:px-4">
      <span className="font-mono text-[0.68rem] tabular text-muted">{String(index + 1).padStart(2, '0')}</span>
      <Link to={`/app/readings/${reading.id}`} className="min-w-0 after:absolute after:inset-0 after:content-['']" data-cursor>
        <span className="block font-display text-[1.45rem] leading-tight [overflow-wrap:anywhere]">{reading.name ?? headlineText(reading.headline)}</span>
        <span className="mt-1 block font-mono text-[0.68rem] uppercase tracking-[0.08em] text-muted">
          {when}
          {reading.name ? ` · ${headlineText(reading.headline)}` : ''}
        </span>
      </Link>
      <span className="col-start-2 flex items-center gap-4 font-mono text-[0.72rem] tabular md:col-start-auto" role="img" aria-label={t("{detected} detected, {uncertain} uncertain, {not_visible} not visible", { detected: reading.counts.detected, uncertain: reading.counts.uncertain, not_visible: reading.counts.not_visible })}>
        <span className="flex items-center gap-1.5"><StatusDot status="detected" /> {reading.counts.detected}</span>
        <span className="flex items-center gap-1.5"><StatusDot status="uncertain" /> {reading.counts.uncertain}</span>
        <span className="flex items-center gap-1.5"><StatusDot status="not_visible" /> {reading.counts.not_visible}</span>
      </span>
      <Link
        to={`/app/chat?reading=${reading.id}`}
        aria-label={t("Chat about {0}{1}", { "0": reading.name ? `“${reading.name}”` : `the reading of ${when}`, "1": reading.conversationCount > 0 ? ` (${plural(reading.conversationCount, 'chat')} so far)` : '' })}
        title={t("Chat about this reading")}
        className="btn btn-ghost btn-sm relative z-10 row-start-1 col-start-3 md:row-start-auto md:col-start-auto"
      >
        <Icon name="chat" size={15} /> {t("Chat")}
        {reading.conversationCount > 0 && <span className="text-muted">{reading.conversationCount}</span>}
      </Link>
      <Icon name="arrow-right" className="hidden text-muted transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-x-1.5 group-hover:text-ink md:block" />
    </li>
  )
}

export default function Dashboard() {
  const { session } = useSession()
  const { profiles, activeProfile, leaveProfile } = useData()
  const navigate = useNavigate()
  const [renaming, setRenaming] = useState<HandProfile | null>(null)

  // reload the readings whenever a reading comes or goes
  const signature = profiles?.map((p) => `${p.id}:${p.readingCount}`).join(',') ?? 'loading'
  const readings = useResource(() => (activeProfile ? api.listReadings(activeProfile.id) : Promise.resolve([] as ReadingSummary[])), [activeProfile?.id, signature])
  const name = session?.kind === 'user' ? session.user.displayName : null
  if (!activeProfile) return null
  const profile = activeProfile
  const others = (profiles?.length ?? 1) > 1

  // back to the profile picker; a locked profile locks again on the way out
  const leave = async () => {
    if (await leaveProfile()) navigate('/app')
  }

  const found = readings.data?.reduce((n, r) => n + r.counts.detected, 0)
  const latest = readings.data?.[0]?.createdAt

  return (
    <div className="space-y-14">
      <header className="relative grid gap-8 border-b rule pb-10 md:grid-cols-[1fr_auto] md:items-end">
        <div className="min-w-0">
          <h1 className="text-balance font-display text-[clamp(3.2rem,8vw,7rem)] font-light leading-[0.92] [overflow-wrap:anywhere]">{profile.name}</h1>
          <p className="mt-4 text-muted">
            {name ? `${greeting()}, ${name}. ` : `${greeting()}. `}
            {profile.owner === 'self' ? t("My hands") : t("Shared with permission")}
          </p>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4 font-mono text-[0.68rem] uppercase tracking-[0.1em]">
            <div>
              <dt className="text-muted">{t("Readings")}</dt>
              <dd className="mt-1 font-display text-3xl normal-case tracking-normal tabular">{profile.readingCount}</dd>
            </div>
            {found !== undefined && (
              <div>
                <dt className="text-muted">{t("Detected")}</dt>
                <dd className="mt-1 font-display text-3xl normal-case tracking-normal tabular">{found}</dd>
              </div>
            )}
            {latest && (
              <div>
                <dt className="text-muted">{t("Latest")}</dt>
                <dd className="mt-1 font-display text-3xl normal-case tracking-normal">{formatDate(latest)}</dd>
              </div>
            )}
            <div>
              <dt className="text-muted">{t("Palm lock")}</dt>
              <dd className="mt-2 text-[0.8rem] normal-case tracking-normal">
                {profile.lock ? (
                  <span className="inline-flex items-center gap-1.5 text-detected">
                    <Icon name="shield" size={14} /> {t("Palm lock on, unlocked here")}
                  </span>
                ) : session?.kind === 'user' ? (
                  <Link to={`/app/lock/${profile.id}`} className="inline-flex items-center gap-1.5 text-accent-ink underline underline-offset-4 hover:text-ink">
                    <Icon name="shield" size={14} /> {t("Add a palm lock")}
                  </Link>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </dd>
            </div>
          </dl>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to="/app/new" className="btn btn-primary !px-7 !py-4">
              <Icon name="plus" size={17} /> {t("New reading")}
            </Link>
            <Link to="/app/chat" className="btn btn-ghost !px-6 !py-4">
              <Icon name="chat" size={17} /> {t("Chat about a reading")}
            </Link>
            <span className="mx-1 hidden h-6 w-px bg-[var(--line)] sm:block" aria-hidden="true" />
            {others && (
              <button type="button" onClick={leave} className="inline-flex items-center gap-1.5 px-2 py-2 text-sm text-muted hover:text-ink">
                <Icon name="swap" size={14} /> {t("Switch profile")}
              </button>
            )}
            {profile.lock && (
              <button type="button" onClick={leave} className="inline-flex items-center gap-1.5 px-2 py-2 text-sm text-muted hover:text-ink">
                <Icon name="shield" size={14} /> {t('Lock {name} now', { name: profile.name })}
              </button>
            )}
            <button type="button" onClick={() => setRenaming(profile)} className="inline-flex items-center gap-1.5 px-2 py-2 text-sm text-muted hover:text-ink">
              <Icon name="pencil" size={14} /> {t("Rename")}
            </button>
          </div>
        </div>
        <div className="relative mx-auto hidden h-72 w-72 md:block lg:h-80 lg:w-80" aria-hidden="true">
          <HandConstellation seed={profile.id} lit className="absolute inset-0 h-full w-full" />
          <span className="absolute bottom-3 left-2">
            <PlanetAvatar seed={profile.id} size={64} />
          </span>
        </div>
      </header>

      <section aria-labelledby="readings-h">
        <h2 id="readings-h" className="mb-2 font-display text-3xl font-light">
          {t('{name}’s readings', { name: profile.name })}
        </h2>
        {readings.error ? (
          <p role="alert" className="text-sm text-danger">
            {readings.error}
          </p>
        ) : readings.data === undefined ? (
          <div className="space-y-3" aria-busy="true">
            {[0, 1].map((i) => (
              <div key={i} className="card h-20 animate-pulse bg-ink/5" />
            ))}
          </div>
        ) : readings.data.length === 0 ? (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-8">
            <div>
              <h3 className="font-display text-xl font-normal">{t('No readings yet for {name}', { name: profile.name })}</h3>
              <p className="mt-1 text-sm text-muted">{t("Upload a clear photo of each palm and the reading appears here.")}</p>
            </div>
            <Link to="/app/new" className="btn btn-primary">
              {t("Start a reading")}{' '}<Icon name="arrow-right" size={16} />
            </Link>
          </div>
        ) : (
          <ul className="border-t rule">
            {readings.data.map((r, i) => (
              <ReadingRow key={r.id} reading={r} index={i} />
            ))}
          </ul>
        )}
      </section>

      <RenameProfileModal profile={renaming} onClose={() => setRenaming(null)} />
    </div>
  )
}
