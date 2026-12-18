import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { ALL_CONTENT, BASE_GAME, cutoffPassed, diff, groupKey, parseSaveJson, questFactPrefixes } from './diff'
import type { SaveCards } from '../types'

// the sample collection is the acceptance fixture: a real converted save.
const fixture = parseSaveJson(readFileSync(new URL('../../../samples/sample-collection.json', import.meta.url), 'utf8'))

describe('parseSaveJson', () => {
  it('accepts the the sample collection shape and the bare map', () => {
    expect(parseSaveJson('{"gwentCards":{"0":{"count":2,"name":"Decoy"}}}')).toEqual({ 0: { count: 2, name: 'Decoy' } })
    expect(parseSaveJson('{"0":{"count":2,"name":"Decoy"}}')).toEqual({ 0: { count: 2, name: 'Decoy' } })
  })

  it('rejects junk with a readable message', () => {
    expect(() => parseSaveJson('not json')).toThrow(/valid JSON/)
    expect(() => parseSaveJson('[]')).toThrow(/gwentCards/)
    expect(() => parseSaveJson('{"gwentCards":{}}')).toThrow(/No Gwent cards/)
  })
})

describe('diff against the sample collection', () => {
  const base = diff(catalog, fixture, BASE_GAME)
  const all = diff(catalog, fixture, ALL_CONTENT)

  it('totals the base game at 199 copies', () => {
    expect(base.totals.copiesTotal).toBe(199)
    expect(base.totals.copiesOwned).toBeGreaterThan(0)
    expect(base.totals.copiesOwned).toBeLessThanOrEqual(199)
    expect(base.totals.namesOwned).toBeLessThanOrEqual(base.totals.namesTotal)
  })

  it('each expansion toggle adds only its own cards', () => {
    const hos = diff(catalog, fixture, { hos: true, bw: false })
    const bw = diff(catalog, fixture, { hos: false, bw: true })
    expect(new Set(hos.groups.map((g) => g.source))).toEqual(new Set(['BaseGame', 'HeartsOfStone']))
    expect(new Set(bw.groups.map((g) => g.source))).toEqual(new Set(['BaseGame', 'BloodAndWine']))
    expect(hos.totals.copiesTotal + bw.totals.copiesTotal - base.totals.copiesTotal).toBe(all.totals.copiesTotal)
  })

  it('base view contains no DLC cards; DLC toggle widens totals', () => {
    expect(base.groups.every((g) => g.source === 'BaseGame')).toBe(true)
    expect(all.totals.copiesTotal).toBeGreaterThan(base.totals.copiesTotal)
    expect(all.groups.some((g) => g.source === 'BloodAndWine')).toBe(true)
  })

  it('missing and incomplete are disjoint and consistent with counts', () => {
    for (const g of base.missing) expect(g.have).toBe(0)
    for (const g of base.incomplete) expect(g.have).toBeGreaterThan(0)
    for (const g of base.incomplete) expect(g.have).toBeLessThan(g.total)
    const keys = new Set(base.missing.map((g) => g.key))
    expect(base.incomplete.some((g) => keys.has(g.key))).toBe(false)
  })

  it('a card with full copies in the save is not reported', () => {
    // Decoy: 3/3 in the sample collection.
    expect(fixture[0].count).toBe(3)
    const reported = [...base.missing, ...base.incomplete].map((g) => g.name)
    expect(reported).not.toContain('Decoy')
  })

  it('a partially owned card is reported as incomplete', () => {
    // Scorch: 2/3 in the sample collection.
    expect(fixture[2].count).toBe(2)
    expect(base.incomplete.find((g) => g.name === 'Scorch')).toMatchObject({ have: 2, total: 3 })
  })

  it("counts Collect 'Em All as 107 names plus 12 leaders", () => {
    expect(base.totals.achievementTotal).toBe(119)
    expect(all.totals.achievementTotal).toBe(119)
    expect(base.groups.find((g) => g.name === 'Ballista')?.achievement).toBe(false) // starter deck
    expect(base.groups.find((g) => g.name === 'Mahakaman Defender')?.achievement).toBe(true)
    expect(base.totals.achievementOwned).toBeLessThanOrEqual(119)
  })

  it('explains random rewards: 51 cards from the merchant pool', () => {
    const random = catalog.cards.filter((c) => c.locations.some((l) => l.note?.startsWith('Random reward')))
    expect(random).toHaveLength(51)
  })

  it("lists Zoltan's Hanged Man's Tree fallback with its condition", () => {
    const zoltan = catalog.cards.find((c) => c.index === 13)!
    expect(zoltan.locations).toContainEqual(
      expect.objectContaining({ type: 'Loot', area: "Hanged Man's Tree", region: 'Velen', note: expect.stringContaining('White Orchard') }),
    )
  })

  it('gives every leader an ability and every other card stats', () => {
    for (const c of catalog.cards) {
      if (c.type === 'Leader') expect(c.leaderAbility, c.name).toBeTruthy()
      else expect(c.leaderAbility).toBeUndefined()
    }
  })

  it('counts copies stored under alias indices', () => {
    // Impera Brigade Guard is saved as 245-248, one copy each.
    expect(base.groups.find((g) => g.name === 'Impera Brigade Guard')).toMatchObject({ have: 4, total: 4 })
    expect(base.groups.find((g) => g.name === 'Crinfrid Reavers Dragon Hunter')).toMatchObject({ have: 2, total: 3 })
  })

  it('knows every index in the sample, including aliases and bonus cards', () => {
    expect(base.unknownInSave).toEqual([])
  })

  it('surfaces unknown indices with copies, skipping zero-count entries', () => {
    const result = diff(catalog, { ...fixture, 999: { count: 1, name: '' }, 998: { count: 0, name: '' } }, BASE_GAME)
    expect(result.unknownInSave.map((u) => u.index)).toEqual([999])
  })
})

describe('diff rules', () => {
  const pick = (...indices: number[]) => catalog.cards.filter((c) => indices.includes(c.index))

  it.each([
    [7, 26],
    [10, 27],
  ])('counts hero %i and its Roach-enabled variant %i as one collectible', (index, alias) => {
    const cards = pick(index)
    const missables = catalog.missables.filter((m) => m.cardIds.includes(index))
    const heroCatalog = { cards, missables }
    const missing = diff(heroCatalog, { 28: { count: 1, name: '' } }, BASE_GAME)
    expect(missing.totals).toMatchObject({ namesOwned: 0, copiesOwned: 0, achievementOwned: 0 })
    expect(missing.missing).toHaveLength(1)
    expect(missing.missables).toHaveLength(missables.length)
    expect(missing.unknownInSave).toEqual([])

    for (const indices of [[index], [alias], [index, alias]]) {
      const owned: SaveCards = Object.fromEntries(
        [...indices, 28].map((id) => [id, { count: 1, name: '' }]),
      )
      const result = diff(heroCatalog, owned, BASE_GAME)
      expect(result.totals).toEqual({
        namesOwned: 1,
        namesTotal: 1,
        copiesOwned: 1,
        copiesTotal: 1,
        achievementOwned: 1,
        achievementTotal: 1,
      })
      expect(result.missing).toEqual([])
      expect(result.incomplete).toEqual([])
      expect(result.missables).toEqual([])
      expect(result.unknownInSave).toEqual([])
    }
  })

  it('flags groups whose save copy is the MY REWARDS version', () => {
    const heroes = { cards: pick(7, 10), missables: [] }
    const card = (id: number) => [id, { count: 1, name: '' }] as const
    const reward = (owned: SaveCards) =>
      Object.fromEntries(diff(heroes, owned, BASE_GAME).groups.map((g) => [g.cards[0].index, g.reward]))

    expect(reward(Object.fromEntries([card(7), card(10), card(28)]))).toEqual({ 7: false, 10: false })
    expect(reward(Object.fromEntries([card(26), card(10)]))).toEqual({ 7: true, 10: false })
    expect(reward(Object.fromEntries([card(7), card(26), card(27)]))).toEqual({ 7: true, 10: true })
  })

  it('summons inherit their parent copies', () => {
    const summon = catalog.cards.find((c) => c.attachedTo != null && c.source === 'BloodAndWine')!
    const owned: SaveCards = { [summon.attachedTo!]: { count: 1, name: '' } }
    const result = diff({ cards: pick(summon.index, summon.attachedTo!), missables: [] }, owned, ALL_CONTENT)
    expect(result.missing).toHaveLength(0)
  })

  it('clamps over-reported copies to maxCopies', () => {
    const owned: SaveCards = { 0: { count: 9, name: 'Decoy' } }
    const result = diff({ cards: pick(0), missables: [] }, owned, BASE_GAME)
    expect(result.totals.copiesOwned).toBe(3)
  })

  it('missable group is reported until every card in it is owned', () => {
    const group = catalog.missables[0]
    const cards = pick(...group.cardIds)
    const some: SaveCards = { [group.cardIds[0]]: { count: 1, name: '' } }
    const every: SaveCards = Object.fromEntries(group.cardIds.map((id) => [id, { count: 1, name: '' }]))
    expect(diff({ cards, missables: [group] }, some, ALL_CONTENT).missables).toHaveLength(group.cardIds.length > 1 ? 1 : 0)
    expect(diff({ cards, missables: [group] }, every, ALL_CONTENT).missables).toHaveLength(0)
  })
})

describe('mark as complete', () => {
  const base = diff(catalog, fixture, BASE_GAME)

  it('moves a missing card out of missing and into marked, updating totals', () => {
    const target = base.missing[0]
    const result = diff(catalog, fixture, BASE_GAME, new Set([target.key]))
    expect(result.missing.map((g) => g.key)).not.toContain(target.key)
    expect(result.marked.map((g) => g.key)).toEqual([target.key])
    expect(result.totals.copiesOwned).toBe(base.totals.copiesOwned + target.total)
    expect(result.totals.namesOwned).toBe(base.totals.namesOwned + 1)
  })

  it('fills an incomplete card to full copies', () => {
    const scorch = base.incomplete.find((g) => g.name === 'Scorch')!
    const result = diff(catalog, fixture, BASE_GAME, new Set([scorch.key]))
    expect(result.incomplete.map((g) => g.key)).not.toContain(scorch.key)
    expect(result.groups.find((g) => g.key === scorch.key)).toMatchObject({ have: 3, total: 3, marked: true })
  })

  it('clears a missable warning once its cards are marked', () => {
    const at = base.missables[0]
    const keys = new Set(at.missing.map(groupKey))
    expect(diff(catalog, fixture, BASE_GAME, keys).missables).not.toContainEqual(expect.objectContaining({ group: at.group }))
  })

  it('does not list a mark the save already satisfies', () => {
    const decoy = base.groups.find((g) => g.name === 'Decoy')!
    expect(diff(catalog, fixture, BASE_GAME, new Set([decoy.key])).marked).toHaveLength(0)
  })
})

describe('missable cutoffs from save facts', () => {
  const byQuest = (q: string) => catalog.missables.find((m) => m.questName === q)!

  it('collects only the prefixes the rules need', () => {
    expect(questFactPrefixes(catalog).sort()).toEqual(
      ['q402_escort_completed', 'q403_', 'sq301_completed', 'sq301_failed', 'sq306_completed', 'sq306_finished'].sort(),
    )
  })

  it('matches exact facts and prefixes, and says unknown without data', () => {
    expect(cutoffPassed(byQuest('High Stakes'), ['sq306_completed'])).toBe(true)
    expect(cutoffPassed(byQuest('High Stakes'), ['sq301_completed'])).toBe(false)
    expect(cutoffPassed(byQuest('A Dangerous Game'), ['q403_race_geralt_won'])).toBe(true)
    expect(cutoffPassed(byQuest('High Stakes'), null)).toBeNull()
    expect(cutoffPassed(byQuest('Gwent: Playing Thaler'), ['sq306_completed'])).toBeNull() // no rule
  })

  it('only Thaler needs advice instead of a rule', () => {
    const advised = catalog.missables.filter((m) => m.advice).map((m) => m.questName)
    expect(advised).toEqual(['Gwent: Playing Thaler'])
    expect(byQuest('Gwent: Playing Thaler').passedWhen).toEqual([])
  })

  it('marks missables as missed in diff', () => {
    const result = diff(catalog, fixture, ALL_CONTENT, new Set(), ['sq301_completed'])
    for (const m of result.missables)
      expect(m.passed).toBe(m.group.questName === 'A Matter of Life and Death' ? true : m.group.passedWhen.length ? false : null)
  })
})
