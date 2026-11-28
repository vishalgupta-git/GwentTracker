import type { SaveCards } from '../types'

/** Optional promotional content, kept outside the collectible catalog. */
export const ROACH_CARD = {
  index: 28,
  name: 'Roach',
  source: 'https://www.thewitcher.com/us/en/my-rewards',
} as const

const HERO_VARIANTS = [
  { standard: 7, enhanced: 26 },
  { standard: 10, enhanced: 27 },
] as const

export const heroVariant = (index: number) => HERO_VARIANTS.find((variant) => variant.standard === index)

export const roachOwned = (owned: SaveCards | null) => (owned?.[ROACH_CARD.index]?.count ?? 0) > 0

export function hasRoachVariant(owned: SaveCards | null, index: number): boolean {
  const variant = heroVariant(index)
  return variant !== undefined && (owned?.[variant.enhanced]?.count ?? 0) > 0
}
