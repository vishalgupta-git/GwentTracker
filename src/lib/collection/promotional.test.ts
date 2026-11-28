import { describe, expect, it } from 'vitest'
import { hasRoachVariant, heroVariant, roachOwned, roachGroup, isPromotional } from './promotional'
import { catalog } from './catalog'
import { ALL_CONTENT, diff } from './diff'
import type { SaveCards } from '../types'

const owned = (...indices: number[]): SaveCards =>
  Object.fromEntries(indices.map((index) => [index, { count: 1, name: '' }]))

describe('promotional display', () => {
  it('recognizes Roach independently of the hero variants', () => {
    expect(roachOwned(owned(28))).toBe(true)
    expect(roachOwned(owned(26, 27))).toBe(false)
    expect(roachOwned(null)).toBe(false)
    expect(roachOwned({ 28: { count: 0, name: '' } })).toBe(false)
  })

  it.each([[7, 26], [10, 27]])('identifies enhanced variant for hero %i', (standard, enhanced) => {
    expect(heroVariant(standard)?.enhanced).toBe(enhanced)
    expect(hasRoachVariant(owned(standard), standard)).toBe(false)
    expect(hasRoachVariant(owned(enhanced), standard)).toBe(true)
    expect(hasRoachVariant(owned(standard, enhanced), standard)).toBe(true)
    expect(hasRoachVariant(owned(28), standard)).toBe(false)
    expect(hasRoachVariant(null, standard)).toBe(false)
  })

  it('exposes a separate read-only group for All cards', () => {
    expect(roachGroup(owned(28))).toMatchObject({ key: 'Neutral/Roach', have: 1, total: 1, achievement: false, marked: false })
    expect(roachGroup(owned(26)).have).toBe(0)
    expect(roachGroup(null).flavor).toContain('Come on, Roach! Faster!')
    expect(roachGroup(null).locations[0].type).toBe('MY REWARDS')
    expect(roachGroup(null).locations[0].note).toContain('December 31, 2023')
    expect(isPromotional(roachGroup(null))).toBe(true)
    expect(diff(catalog, owned(28), ALL_CONTENT).groups.some(isPromotional)).toBe(false)
  })

  it('does not affect progress, missing cards or route inputs', () => {
    const without = diff(catalog, owned(26, 27), ALL_CONTENT)
    const withRoach = diff(catalog, owned(26, 27, 28), ALL_CONTENT)
    expect(withRoach).toEqual(without)
    expect(heroVariant(28)).toBeUndefined()
  })
})
