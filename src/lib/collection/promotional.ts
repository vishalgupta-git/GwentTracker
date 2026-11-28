import type { CardGroup, ReferenceCard, SaveCards } from '../types'

/** Optional promotional content, kept outside the collectible catalog. */
export const ROACH_CARD = {
  index: 28,
  name: 'Roach',
  source: 'https://www.thewitcher.com/us/en/my-rewards',
  wiki: 'https://witcher.fandom.com/wiki/Roach_(gwent_card)',
  itemId: 'gwint_card_roach',
  introduced: 'December 14, 2022',
  claimDeadline: 'December 31, 2023',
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

export const ROACH_NOTE = 'Optional MY REWARDS card. New claims ended December 31, 2023. Can be summoned by reward Geralt and Ciri. Not required for collection completion or Collect \'Em All.'
const roachCard: ReferenceCard = {
  index: 28, name: 'Roach', deck: 'Neutral', type: 'Unit', maxCopies: 1,
  source: 'BaseGame', missable: false, achievement: false, strength: 3,
  rows: ['melee'], abilities: [], flavor: '"Come on, Roach! Faster!"',
  locations: [{
    type: 'MY REWARDS',
    note: 'Originally available to Complete Edition owners who played standalone GWENT. Released with Patch 4.0 on December 14, 2022. New claims ended December 31, 2023.',
  }],
}

/** Presentation only: never pass this group to the collectible diff or route planner. */
export function roachGroup(owned: SaveCards | null): CardGroup {
  return {
    key: 'Neutral/Roach', name: 'Roach', deck: 'Neutral', type: 'Unit',
    source: 'BaseGame', missable: false, achievement: false, cards: [roachCard],
    have: Number(roachOwned(owned)), total: 1, marked: false,
    flavor: roachCard.flavor, locations: roachCard.locations,
  }
}
export const isPromotional = (group: CardGroup) => group.cards[0]?.index === ROACH_CARD.index
