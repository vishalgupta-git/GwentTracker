import type {
  Catalog,
  CardGroup,
  DiffResult,
  Location,
  MissableGroup,
  MissableStatus,
  ReferenceCard,
  SaveCards,
} from '../types'

/**
 * Parses an uploaded collection file. Accepts the sample-collection.json shape
 * `{"gwentCards": {...}}` or the bare `{"<index>": {...}}` map.
 * Throws an Error with a user-facing message on bad input.
 */
export function parseSaveJson(text: string): SaveCards {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't valid JSON.")
  }
  const map = isRecord(data) && 'gwentCards' in data ? data.gwentCards : data
  if (!isRecord(map)) throw new Error('Expected an object of the form {"gwentCards": {...}}.')

  const out: SaveCards = {}
  for (const [key, value] of Object.entries(map)) {
    if (!/^\d+$/.test(key) || !isRecord(value) || typeof value.count !== 'number') continue
    out[key] = { count: value.count, name: typeof value.name === 'string' ? value.name : '' }
  }
  if (Object.keys(out).length === 0) throw new Error('No Gwent cards found in that file.')
  return out
}

/** Stable id for a row: every catalog index sharing deck + name. */
export const groupKey = (c: { deck: string; name: string }) => `${c.deck}/${c.name}`

/**
 * Roach is a promotional card outside the collection. The Roach-enabled
 * Geralt and Ciri variants are catalog aliases of their standard hero cards.
 */
const BONUS_CARDS = [28]

/** Alias indices of the MY REWARDS hero versions (Geralt 26, Ciri 27: Hero + Muster, summon Roach). */
const REWARD_VARIANTS = new Set([26, 27])

/** Which expansions to include alongside the base game. */
export interface Scope {
  hos: boolean
  bw: boolean
}
export const BASE_GAME: Scope = { hos: false, bw: false }
export const ALL_CONTENT: Scope = { hos: true, bw: true }

/** Fact name prefixes the save reader should collect for missable cutoffs. */
export function questFactPrefixes(catalog: Catalog): string[] {
  return [...new Set(catalog.missables.flatMap((m) => m.passedWhen.map((f) => f.replace(/\*$/, ''))))]
}

/** Whether a missable's cutoff has passed, given the save's facts. */
export function cutoffPassed(group: MissableGroup, facts: readonly string[] | null): boolean | null {
  if (!facts || group.passedWhen.length === 0) return null
  return group.passedWhen.some((rule) =>
    rule.endsWith('*') ? facts.some((f) => f.startsWith(rule.slice(0, -1))) : facts.includes(rule),
  )
}

/**
 * @param marked group keys the user marked complete by hand; those count as
 *   fully collected regardless of the save.
 * @param facts quest facts from the save (see questFactPrefixes); null = unknown.
 */
export function diff(
  catalog: Catalog,
  owned: SaveCards,
  scope: Scope,
  marked: ReadonlySet<string> = new Set(),
  facts: readonly string[] | null = null,
): DiffResult {
  const inScope = (c: ReferenceCard) =>
    c.source === 'BaseGame' || (c.source === 'HeartsOfStone' ? scope.hos : scope.bw)
  const byIndex = new Map(catalog.cards.map((c) => [c.index, c]))
  const known = new Set<number>(BONUS_CARDS)
  for (const c of catalog.cards) for (const i of [c.index, ...(c.aliases ?? [])]) known.add(i)
  const countAt = (i: number) => Math.max(owned[i]?.count ?? 0, 0)

  // Copies held per card, summed over its alias indices and clamped to
  // maxCopies (some saves over-report leaders). Summons mirror their parent
  // since the save never lists them.
  const savedOf = (c: ReferenceCard): number => {
    const source = c.attachedTo != null ? (byIndex.get(c.attachedTo) ?? c) : c
    const count = [source.index, ...(source.aliases ?? [])].reduce((n, i) => n + countAt(i), 0)
    return Math.min(count, c.maxCopies)
  }
  const haveOf = (c: ReferenceCard): number => (marked.has(groupKey(c)) ? c.maxCopies : savedOf(c))

  const groupMap = new Map<string, CardGroup>()
  const saved = new Map<string, number>()
  for (const card of catalog.cards) {
    if (!inScope(card)) continue
    const key = groupKey(card)
    let g = groupMap.get(key)
    if (!g) {
      g = {
        key,
        name: card.name,
        deck: card.deck,
        type: card.type,
        source: card.source,
        missable: false,
        achievement: false,
        flavor: card.flavor,
        cards: [],
        have: 0,
        total: 0,
        marked: marked.has(key),
        reward: false,
        locations: [],
      }
      groupMap.set(key, g)
    }
    g.cards.push(card)
    g.missable ||= card.missable
    g.achievement ||= card.achievement
    g.reward ||= (card.aliases ?? []).some((i) => REWARD_VARIANTS.has(i) && countAt(i) > 0)
    g.have += haveOf(card)
    saved.set(key, (saved.get(key) ?? 0) + savedOf(card))
    g.total += card.maxCopies
    g.locations = mergeLocations(g.locations, card.locations)
  }
  const groups = [...groupMap.values()]

  const missing = groups.filter((g) => g.have === 0)
  const incomplete = groups.filter((g) => g.have > 0 && g.have < g.total)
  const markedGroups = groups.filter((g) => g.marked && (saved.get(g.key) ?? 0) < g.total)

  const missables: MissableStatus[] = []
  for (const group of catalog.missables) {
    const cards = group.cardIds.map((id) => byIndex.get(id)).filter((c): c is ReferenceCard => !!c && inScope(c))
    const lacking = cards.filter((c) => haveOf(c) === 0)
    if (lacking.length) missables.push({ group, missing: lacking, passed: cutoffPassed(group, facts) })
  }

  const unknownInSave = Object.entries(owned)
    .map(([k, raw]) => ({ index: Number(k), raw }))
    .filter(({ index, raw }) => raw.count > 0 && !known.has(index))
    .sort((a, b) => a.index - b.index)

  const names = new Map<string, boolean>()
  for (const g of groups) names.set(g.name, (names.get(g.name) ?? false) || g.have > 0)

  return {
    groups,
    missing,
    incomplete,
    marked: markedGroups,
    missables,
    unknownInSave,
    totals: {
      namesOwned: [...names.values()].filter(Boolean).length,
      namesTotal: names.size,
      copiesOwned: groups.reduce((n, g) => n + g.have, 0),
      copiesTotal: groups.reduce((n, g) => n + g.total, 0),
      achievementOwned: groups.filter((g) => g.achievement && g.have > 0).length,
      achievementTotal: groups.filter((g) => g.achievement).length,
    },
  }
}

/** Human-readable one-liner for a location. */
export function describeLocation(l: Location): string {
  const who = l.npc ?? l.quest
  const where = [l.area, l.territory, l.region].filter(Boolean).join(', ')
  return [l.type, who, where].filter(Boolean).join(' — ')
}

function mergeLocations(a: Location[], b: Location[]): Location[] {
  const seen = new Set(a.map(describeLocation))
  return [...a, ...b.filter((l) => !seen.has(describeLocation(l)))]
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
