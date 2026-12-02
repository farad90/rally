import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useSearch } from 'wouter';
import { FiArrowUp, FiX } from 'react-icons/fi';
import { useAuthStore } from '../store/auth';
import { getCommunity } from '../api/communities';
import { createTournament, type NewEntry } from '../api/competitions';
import { getGuestPlayers, type GuestPlayer } from '../api/guests';
import { ApiError } from '../api/client';
import { normalizePhone } from '../lib/phone';
import { fmtNum, t } from '../i18n';
import type { Sport, UserSearchResult } from '../api/types';
import { UserPicker } from '../components/UserPicker';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  Chip,
  ErrorBox,
  Field,
  Input,
  Select,
  SPORT_LABELS,
} from '../components/ui';

type Format = 'knockout' | 'league' | 'groups';

type Person =
  | { key: string; kind: 'member'; id: string; name: string; initials: string; tone: string; avatarUrl: string | null }
  | { key: string; kind: 'guest'; name: string; nameEn?: string; phone: string | null; guestPlayerId?: string };

const SPORTS: Sport[] = ['tennis', 'padel', 'pickleball'];

/** Sports that offer a choice of match format (data, not a sport branch). */
const SCORING_PRESETS: Partial<Record<Sport, Array<{ id: string; label: () => string }>>> = {
  tennis: [
    { id: 'bestOf3MatchTiebreak', label: () => t('w_t_preset_tiebreak') },
    { id: 'standardBestOf3', label: () => t('w_t_preset_full') },
    { id: 'proSet', label: () => t('w_t_preset_pro') },
    { id: 'singleSet', label: () => t('w_t_preset_single') },
  ],
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const isPowerOfTwo = (n: number) => n >= 2 && (n & (n - 1)) === 0;

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export default function NewTournament() {
  const [, navigate] = useLocation();
  const communityId = new URLSearchParams(useSearch()).get('communityId') ?? undefined;
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();

  const community = useQuery({
    queryKey: ['community', communityId],
    queryFn: () => getCommunity(communityId!),
    enabled: !!communityId,
  });
  const saved = useQuery({ queryKey: ['guest-players'], queryFn: getGuestPlayers });

  const [name, setName] = useState('');
  const [sportId, setSportId] = useState<Sport | ''>('');
  const [format, setFormat] = useState<Format>('knockout');
  const [randomDraw, setRandomDraw] = useState(true);
  const [legs, setLegs] = useState<'single' | 'double'>('single');
  const [groupCount, setGroupCount] = useState(2);
  const [advancing, setAdvancing] = useState(2);
  // Knockout with a qualifying round: some teams play it first, `qualifiers`
  // of them reach the main draw. A team is marked by its roster-row key.
  const [qualifying, setQualifying] = useState(false);
  const [qualifiers, setQualifiers] = useState(2);
  const [qualifyingTeams, setQualifyingTeams] = useState<string[]>([]);
  const [preset, setPreset] = useState('bestOf3MatchTiebreak');
  const [noAd, setNoAd] = useState(false);
  const [doubles, setDoubles] = useState(false);
  const [teams, setTeams] = useState<Person[][]>([]);
  // Doubles: players are added one by one and wait here until they are put
  // into a team.
  const [pool, setPool] = useState<Person[]>([]);
  const [poolSel, setPoolSel] = useState<string[]>([]);
  // Group stage: team key -> group index. A team not listed is in the group
  // its roster position gives (listed order, round by round).
  const [groupMap, setGroupMap] = useState<Record<string, number>>({});
  const [pairing, setPairing_] = useState<'bySeed' | 'adjacentGroups'>('bySeed');
  const [listed, setListed] = useState(!!communityId);
  const [guestName, setGuestName] = useState('');
  const [guestNameEn, setGuestNameEn] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const teamSize = doubles ? 2 : 1;
  // Only offered (and sent) when it can work: one qualifier from 2, 4, 8... groups.
  const effectivePairing = advancing === 1 && isPowerOfTwo(groupCount) ? pairing : 'bySeed';
  const teamKey = (team: Person[]) => team.map((p) => p.key).join('|');
  const useQualifying = format === 'knockout' && qualifying;
  const isQualifyingTeam = (team: Person[]) => useQualifying && qualifyingTeams.includes(teamKey(team));
  const people = [...teams.flat(), ...pool];
  const sports = communityId ? ((community.data?.sports ?? []) as Sport[]) : SPORTS;
  const presets = sportId ? SCORING_PRESETS[sportId] : undefined;

  function isAdded(p: { memberId?: string; guestPlayerId?: string; phone?: string | null }) {
    return people.some((x) =>
      x.kind === 'member'
        ? x.id === p.memberId
        : (!!p.guestPlayerId && x.guestPlayerId === p.guestPlayerId) || (!!p.phone && x.phone === p.phone),
    );
  }

  function add(person: Person) {
    if (doubles) {
      setPool((prev) => [...prev, person]);
      return;
    }
    setTeams((prev) => {
      const open = prev.findIndex((team) => team.length < teamSize);
      if (open === -1) return [...prev, [person]];
      return prev.map((team, i) => (i === open ? [...team, person] : team));
    });
  }

  function addMember(u: Pick<UserSearchResult, 'id' | 'name' | 'initials' | 'tone' | 'avatarUrl'>) {
    setAddError(null);
    if (isAdded({ memberId: u.id })) {
      setAddError(t('w_t_err_duplicate'));
      return;
    }
    add({ key: `m:${u.id}`, kind: 'member', id: u.id, name: u.name, initials: u.initials, tone: u.tone, avatarUrl: u.avatarUrl });
  }

  function addSaved(g: GuestPlayer) {
    setAddError(null);
    if (isAdded({ guestPlayerId: g.id, phone: g.phone })) {
      setAddError(t('w_t_err_duplicate'));
      return;
    }
    add({ key: `s:${g.id}`, kind: 'guest', name: g.name, nameEn: g.nameEn ?? undefined, phone: g.phone, guestPlayerId: g.id });
  }

  function addGuest() {
    setAddError(null);
    setNotice(null);
    const trimmed = guestName.trim();
    if (!trimmed) {
      setAddError(t('w_t_err_guest_name'));
      return;
    }
    let phone: string | null = null;
    if (guestPhone.trim()) {
      phone = normalizePhone(guestPhone);
      if (!phone) {
        setAddError(t('w_t_err_phone'));
        return;
      }
    }
    // The server treats a known number as the same person, so show that name.
    const known = phone ? saved.data?.find((g) => g.phone === phone) : undefined;
    if (known) {
      addSaved(known);
      if (known.name !== trimmed) setNotice(t('w_t_phone_reused', { name: known.name }));
    } else {
      if (isAdded({ phone })) {
        setAddError(t('w_t_err_duplicate'));
        return;
      }
      add({ key: `g:${Date.now()}:${Math.random()}`, kind: 'guest', name: trimmed, nameEn: guestNameEn.trim() || undefined, phone });
    }
    setGuestName('');
    setGuestNameEn('');
    setGuestPhone('');
  }

  function remove(key: string) {
    setPoolSel((prev) => prev.filter((k) => k !== key));
    if (pool.some((p) => p.key === key)) {
      setPool((prev) => prev.filter((p) => p.key !== key));
      return;
    }
    // Removing one of a pair sends the partner back to wait for a new team.
    const partners = teams.filter((team) => team.some((p) => p.key === key)).flatMap((team) => team.filter((p) => p.key !== key));
    setTeams((prev) => prev.filter((team) => !team.some((p) => p.key === key)));
    if (partners.length) setPool((prev) => [...prev, ...partners]);
  }

  function togglePoolSel(key: string) {
    setPoolSel((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev.length >= 2 ? prev : [...prev, key]));
  }

  function makeTeam() {
    const chosen = pool.filter((p) => poolSel.includes(p.key));
    if (chosen.length !== 2) return;
    setTeams((prev) => [...prev, chosen]);
    setPool((prev) => prev.filter((p) => !poolSel.includes(p.key)));
    setPoolSel([]);
  }

  function splitTeam(index: number) {
    const team = teams[index];
    setTeams((prev) => prev.filter((_, i) => i !== index));
    setPool((prev) => [...prev, ...team]);
    setGroupMap(({ [teamKey(team)]: _gone, ...rest }) => rest);
    setQualifyingTeams((prev) => prev.filter((k) => k !== teamKey(team)));
  }

  const groupOf = (team: Person[], index: number) => groupMap[teamKey(team)] ?? index % Math.max(groupCount, 1);

  function moveToGroup(team: Person[], group: number) {
    setGroupMap((prev) => ({ ...prev, ...Object.fromEntries(teams.map((tm, i) => [teamKey(tm), prev[teamKey(tm)] ?? groupOf(tm, i)])), [teamKey(team)]: group }));
  }

  /** A fresh random draw: shuffle, then deal the teams out one group at a time. */
  function drawGroupsAtRandom() {
    const next: Record<string, number> = {};
    shuffled(teams).forEach((team, i) => {
      next[teamKey(team)] = i % Math.max(groupCount, 1);
    });
    setGroupMap(next);
  }

  function moveUp(index: number) {
    setTeams((prev) => {
      const next = [...prev];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });
  }

  function toggleQualifying(team: Person[]) {
    const key = teamKey(team);
    setQualifyingTeams((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function setPairing(next: boolean) {
    setDoubles(next);
    setQualifyingTeams([]);
    setGroupMap({});
    setPoolSel([]);
    const all = [...teams.flat(), ...pool];
    setTeams(next ? [] : chunk(all, 1));
    setPool(next ? all : []);
  }

  function validate(): string | null {
    if (!name.trim()) return t('w_t_err_name');
    if (!sportId) return t('w_t_err_sport');
    if (pool.length > 0) return t('w_t_err_pool');
    if (teams.some((team) => team.length !== teamSize)) return t('w_t_err_incomplete_team');
    if (teams.length < 2) return t('w_t_err_players', { n: fmtNum(2) });
    if (format === 'groups') {
      if (groupCount < 1 || teams.length < groupCount * 2) {
        return t('w_t_err_groups', { n: fmtNum(Math.max(groupCount, 1) * 2) });
      }
      const sizes = Array.from({ length: groupCount }, (_, g) => teams.filter((tm, i) => groupOf(tm, i) === g).length);
      if (sizes.some((n) => n < 2)) return t('w_t_err_group_small');
      const smallest = Math.min(...sizes);
      if (advancing < 1 || advancing > smallest || advancing * groupCount < 2) {
        return t('w_t_err_advancing', { n: fmtNum(smallest) });
      }

    }
    if (useQualifying) {
      const playing = teams.filter(isQualifyingTeam).length;
      if (![1, 2, 4, 8, 16].includes(qualifiers)) return t('w_t_err_qual_power');
      if (playing <= qualifiers) return t('w_t_err_qual_players');
      if (teams.length - playing + qualifiers < 2) return t('w_t_err_qual_main');
    }
    return null;
  }

  function toEntry(team: Person[], index: number): NewEntry {
    const members = team.flatMap((p) => (p.kind === 'member' ? [p.id] : []));
    const guests = team.flatMap((p) =>
      p.kind === 'guest'
        ? [p.guestPlayerId ? { guestPlayerId: p.guestPlayerId } : { name: p.name, nameEn: p.nameEn, phone: p.phone ?? undefined }]
        : [],
    );
    return {
      type: doubles ? 'pair' : 'player',
      memberUserIds: members,
      ...(isQualifyingTeam(team) ? { qualifying: true } : {}),
      ...(format === 'groups' ? { group: groupOf(team, index) } : {}),
      ...(guests.length ? { guests } : {}),
      // The server names entries that contain a guest; name member pairs here.
      ...(!guests.length && doubles ? { name: team.map((p) => p.name).join(' + ') } : {}),
    };
  }

  async function submit() {
    const problem = validate();
    setError(problem);
    if (problem) return;

    // Groups are placed explicitly (see the group editor), so entry order
    // carries no meaning for them.
    const ordered = teams;
    const rules: Record<Format, Record<string, unknown>> = {
      knockout: {
        variant: 'single',
        seedingMethod: randomDraw ? 'randomDraw' : 'registrationOrder',
        ...(useQualifying ? { qualifiers } : {}),
      },
      league: { variant: 'roundRobin', legs },
      groups: {
        variant: 'groupKnockout',
        numberOfGroups: groupCount,
        advancingPerGroup: advancing,
        ...(effectivePairing === 'adjacentGroups' ? { knockoutPairing: 'adjacentGroups' } : {}),
      },
    };

    setBusy(true);
    try {
      const created = await createTournament({
        communityId,
        sportId,
        name: name.trim(),
        formatType: format === 'knockout' ? 'bracket' : 'pool',
        listed,
        entries: ordered.map((team, i) => toEntry(team, i)),
        formatRulesConfig: rules[format],
        ...(presets ? { scoringFormatConfig: { preset, noAd } } : {}),
      });
      qc.invalidateQueries({ queryKey: ['my-competitions'] });
      qc.invalidateQueries({ queryKey: ['competitions'] });
      qc.invalidateQueries({ queryKey: ['guest-players'] });
      navigate(`/competitions/${created.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_t_create_failed'));
    } finally {
      setBusy(false);
    }
  }

  const savedAvailable = (saved.data ?? []).filter((g) => !isAdded({ guestPlayerId: g.id, phone: g.phone }));

  return (
    <div className="stack">
      <p className="title">{t('w_t_new_title')}</p>
      {communityId && community.data && <p className="subtitle">{t('w_ladder_inside', { name: community.data.name })}</p>}

      <Card>
        <CardBody>
          <Field label={t('w_t_name_label')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('w_t_name_ph')} />
          </Field>
          <Field label={t('w_sport_label')}>
            <div className="row row--wrap">
              {sports.map((s) => (
                <Chip key={s} selected={sportId === s} onClick={() => setSportId(s)}>
                  {SPORT_LABELS[s] ?? s}
                </Chip>
              ))}
            </div>
          </Field>
          {presets && (
            <Field label={t('w_t_scoring_label')}>
              <Select value={preset} onChange={(e) => setPreset(e.target.value)}>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label()}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {presets && (
            <div className="row row--between">
              <div>
                <strong>{t('w_t_noad_label')}</strong>
                <p className="muted">{t('w_t_noad_hint')}</p>
              </div>
              <button
                type="button"
                role="switch"
                className="switch"
                aria-checked={noAd}
                aria-label={t('w_t_noad_label')}
                onClick={() => setNoAd((v) => !v)}
              >
                <span className="switch__knob" />
              </button>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <span className="section-title">{t('w_t_format_label')}</span>
          {(['knockout', 'league', 'groups'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={format === f ? 'choice choice--on' : 'choice'}
              aria-pressed={format === f}
              onClick={() => setFormat(f)}
            >
              <strong>{t(`w_t_fmt_${f}`)}</strong>
              <span className="muted">{t(`w_t_fmt_${f}_hint`)}</span>
            </button>
          ))}

          {format === 'knockout' && (
            <>
              <div className="row row--between">
                <div>
                  <strong>{t('w_t_qual_toggle')}</strong>
                  <p className="muted">{t('w_t_qual_hint')}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  className="switch"
                  aria-checked={qualifying}
                  aria-label={t('w_t_qual_toggle')}
                  onClick={() => setQualifying((v) => !v)}
                >
                  <span className="switch__knob" />
                </button>
              </div>
              {qualifying && (
                <Field label={t('w_t_qual_count')}>
                  <Input
                    type="number"
                    min={1}
                    max={16}
                    value={qualifiers}
                    onChange={(e) => setQualifiers(Math.trunc(Number(e.target.value)))}
                  />
                </Field>
              )}
            </>
          )}

          {format === 'league' && (
            <div className="row row--wrap">
              <Chip selected={legs === 'single'} onClick={() => setLegs('single')}>
                {t('w_t_legs_single')}
              </Chip>
              <Chip selected={legs === 'double'} onClick={() => setLegs('double')}>
                {t('w_t_legs_double')}
              </Chip>
            </div>
          )}

          {format === 'groups' && (
            <div className="row">
              <Field label={t('w_t_groups_count')}>
                <Input
                  type="number"
                  min={1}
                  value={groupCount}
                  onChange={(e) => {
                    setGroupCount(Math.trunc(Number(e.target.value)));
                    setGroupMap({});
                  }}
                />
              </Field>
              <Field label={t('w_t_advancing_count')}>
                <Input
                  type="number"
                  min={1}
                  value={advancing}
                  onChange={(e) => setAdvancing(Math.trunc(Number(e.target.value)))}
                />
              </Field>
            </div>
          )}

          {format === 'groups' && advancing === 1 && isPowerOfTwo(groupCount) && (
            <Field label={t('w_t_pair_label')} hint={t('w_t_pair_hint')}>
              <div className="row row--wrap">
                <Chip selected={pairing === 'bySeed'} onClick={() => setPairing_('bySeed')}>
                  {t('w_t_pair_seed')}
                </Chip>
                <Chip selected={pairing === 'adjacentGroups'} onClick={() => setPairing_('adjacentGroups')}>
                  {t('w_t_pair_adjacent')}
                </Chip>
              </div>
            </Field>
          )}

          {format === 'knockout' && (
            <Field label={t('w_t_draw_label')}>
              <div className="row row--wrap">
                <Chip selected={randomDraw} onClick={() => setRandomDraw(true)}>
                  {t('w_t_draw_random')}
                </Chip>
                <Chip selected={!randomDraw} onClick={() => setRandomDraw(false)}>
                  {t('w_t_draw_listed')}
                </Chip>
              </div>
            </Field>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <div className="row row--between">
            <span className="section-title">{t('w_t_players_label')}</span>
            <span className="muted">
              {t(doubles ? 'w_t_teams_count' : 'w_t_players_count', { n: fmtNum(teams.length) })}
            </span>
          </div>
          <div className="row row--wrap">
            <Chip selected={!doubles} onClick={() => setPairing(false)}>
              {t('w_singles')}
            </Chip>
            <Chip selected={doubles} onClick={() => setPairing(true)}>
              {t('w_doubles')}
            </Chip>
          </div>

          {teams.map((team, index) => (
            <div className="roster-row" key={team.map((p) => p.key).join('|')}>
              <span className="roster-row__n numeral">{fmtNum(index + 1)}</span>
              <div className="roster-row__people">
                {team.map((p) => (
                  <div className="row" key={p.key}>
                    {p.kind === 'member' ? (
                      <Avatar initials={p.initials} tone={p.tone} avatarUrl={p.avatarUrl} size={28} />
                    ) : (
                      <Avatar initials={p.name.slice(0, 2)} tone="guest" size={28} />
                    )}
                    <span dir="auto" className="roster-row__name">
                      {p.name}
                    </span>
                    {p.kind === 'guest' && <span className="muted">{t('w_t_guest_tag')}</span>}
                    <button type="button" className="icon-btn" onClick={() => remove(p.key)} aria-label={t('w_t_remove')}>
                      <FiX size={16} />
                    </button>
                  </div>
                ))}
                {team.length < teamSize && <span className="muted">{t('w_t_need_partner')}</span>}
              </div>
              {useQualifying && team.length === teamSize && (
                <Chip selected={isQualifyingTeam(team)} onClick={() => toggleQualifying(team)}>
                  {isQualifyingTeam(team) ? t('w_t_qual_tag') : t('w_t_qual_direct_tag')}
                </Chip>
              )}
              {doubles && (
                <Button size="sm" kind="ghost" onClick={() => splitTeam(index)}>
                  {t('w_t_split_team')}
                </Button>
              )}
              {index > 0 && (
                <button type="button" className="icon-btn" onClick={() => moveUp(index)} aria-label={t('w_t_move_up')}>
                  <FiArrowUp size={16} />
                </button>
              )}
            </div>
          ))}

          {doubles && (
            <div className="stack">
              <span className="section-title">{t('w_t_pool_title')}</span>
              {pool.length === 0 ? (
                <p className="muted">{t('w_t_pool_empty')}</p>
              ) : (
                <>
                  <p className="muted">{t('w_t_pool_hint')}</p>
                  <div className="row row--wrap">
                    {pool.map((p) => (
                      <span key={p.key} className="row">
                        <Chip selected={poolSel.includes(p.key)} onClick={() => togglePoolSel(p.key)}>
                          {p.name}
                        </Chip>
                        <button type="button" className="icon-btn" onClick={() => remove(p.key)} aria-label={t('w_t_remove')}>
                          <FiX size={14} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <Button size="sm" kind="primary" disabled={poolSel.length !== 2} onClick={makeTeam}>
                    {t('w_t_make_team')}
                  </Button>
                </>
              )}
            </div>
          )}

          {addError && <ErrorBox message={addError} />}
          {notice && <p className="muted">{notice}</p>}

          <hr className="divider" />
          <Field label={t('w_t_add_member')}>
            <UserPicker selected={null} onSelect={addMember} onClear={() => {}} placeholder={t('w_picker_ph')} />
          </Field>
          {user && !isAdded({ memberId: user.id }) && (
            <Button size="sm" kind="ghost" onClick={() => addMember(user)}>
              {t('w_t_add_me')}
            </Button>
          )}

          <hr className="divider" />
          <Field label={t('w_t_add_guest')} hint={t('w_t_guest_phone_hint')}>
            <div className="stack">
              <Input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder={t('w_t_guest_name')} />
              <Input
                dir="ltr"
                value={guestNameEn}
                onChange={(e) => setGuestNameEn(e.target.value)}
                placeholder={t('w_t_guest_name_en')}
              />
              <Input
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addGuest()}
                placeholder={t('w_t_guest_phone')}
              />
              <Button size="sm" kind="primary" onClick={addGuest}>
                {t('w_t_add')}
              </Button>
            </div>
          </Field>

          {savedAvailable.length > 0 && (
            <Field label={t('w_t_saved_guests')}>
              <div className="row row--wrap">
                {savedAvailable.map((g) => (
                  <Chip key={g.id} onClick={() => addSaved(g)}>
                    {g.name}
                  </Chip>
                ))}
              </div>
            </Field>
          )}
        </CardBody>
      </Card>

      {format === 'groups' && teams.length > 0 && (
        <Card>
          <CardBody>
            <div className="row row--between">
              <span className="section-title">{t('w_t_groups_edit_title')}</span>
              <Button size="sm" kind="ghost" onClick={drawGroupsAtRandom}>
                {t('w_t_groups_redraw')}
              </Button>
            </div>
            <p className="muted">{t('w_t_groups_hint')}</p>
            {Array.from({ length: Math.max(groupCount, 1) }, (_, g) => {
              const members = teams.map((team, i) => ({ team, i })).filter(({ team, i }) => groupOf(team, i) === g);
              return (
                <div className="stack" key={g}>
                  <strong>{t('w_t_group', { n: LETTERS[g] ?? String(g + 1) })}</strong>
                  {members.length === 0 && <p className="muted">{t('w_t_group_empty')}</p>}
                  {members.map(({ team }) => (
                    <div className="roster-row" key={teamKey(team)}>
                      <span dir="auto" className="roster-row__name" style={{ flex: 1, minWidth: 0 }}>
                        {team.map((p) => p.name).join(' + ')}
                      </span>
                      <Select
                        style={{ width: 120, flex: 'none' }}
                        value={g}
                        aria-label={t('w_t_group_move')}
                        onChange={(e) => moveToGroup(team, Number(e.target.value))}
                      >
                        {Array.from({ length: Math.max(groupCount, 1) }, (_, k) => (
                          <option key={k} value={k}>
                            {t('w_t_group', { n: LETTERS[k] ?? String(k + 1) })}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ))}
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
          <div className="row row--between">
            <div>
              <strong>{t('w_t_listed_label')}</strong>
              <p className="muted">{t(community.data?.visibility === 'private' ? 'w_t_listed_hint_private' : 'w_t_listed_hint')}</p>
            </div>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={listed}
              aria-label={t('w_t_listed_label')}
              onClick={() => setListed((v) => !v)}
            >
              <span className="switch__knob" />
            </button>
          </div>
        </CardBody>
      </Card>

      {error && <ErrorBox message={error} />}
      <Button kind="accent" block disabled={busy} onClick={submit}>
        {busy ? '...' : t('w_t_create_btn')}
      </Button>
    </div>
  );
}
