import type { FamilyId, PageId, PageMeta, ReactorId, ReactorMeta } from './types'

export const FAMILIES: readonly { readonly id: FamilyId; readonly name: string }[] = [
  { id: 'today', name: "Today's fleet" },
  { id: 'gen4', name: 'Gen IV' },
  { id: 'smr', name: 'SMRs and microreactors' },
  { id: 'marine', name: 'Marine and floating' },
]

type MetaWithoutId = Omit<ReactorMeta, 'id'>

const REACTORS: Readonly<Record<ReactorId, MetaWithoutId>> = {
  pwr: {
    pageId: 'pwr',
    family: 'today',
    name: 'Pressurised water reactor',
    shortName: 'PWR',
    tagline: 'High pressure keeps the water liquid, and a second loop makes the steam.',
    coolant: 'light-water',
  },
  bwr: {
    pageId: 'bwr',
    family: 'today',
    name: 'Boiling water reactor',
    shortName: 'BWR',
    tagline: 'Water boils in the core and the steam goes straight to the turbine.',
    coolant: 'light-water',
  },
  phwr: {
    pageId: 'phwr',
    family: 'today',
    name: 'Pressurised heavy water reactor',
    shortName: 'PHWR / CANDU',
    tagline: 'Heavy water lets it run on natural uranium and refuel without stopping.',
    coolant: 'heavy-water',
  },
  agr: {
    pageId: 'agr',
    family: 'today',
    name: 'Advanced gas-cooled reactor',
    shortName: 'AGR',
    tagline: 'Carbon dioxide gas carries heat out of a large graphite core.',
    coolant: 'co2',
  },
  rbmk: {
    pageId: 'rbmk',
    family: 'today',
    name: 'RBMK channel reactor',
    shortName: 'RBMK',
    tagline: 'Water boils in separate channels that pass through a graphite core.',
    coolant: 'light-water',
  },
  sfr: {
    pageId: 'sfr',
    family: 'gen4',
    name: 'Sodium-cooled fast reactor',
    shortName: 'SFR',
    tagline: 'Liquid sodium cools a compact core that uses fast neutrons.',
    coolant: 'sodium',
  },
  lfr: {
    pageId: 'lfr',
    family: 'gen4',
    name: 'Lead-cooled fast reactor',
    shortName: 'LFR',
    tagline: 'Molten lead cools a fast core at low pressure and does not burn in air.',
    coolant: 'lead',
  },
  msr: {
    pageId: 'msr',
    family: 'gen4',
    name: 'Molten salt reactor',
    shortName: 'MSR',
    tagline: 'The fuel is dissolved in hot liquid salt that flows through the core.',
    coolant: 'molten-salt',
  },
  htgr: {
    pageId: 'htgr',
    family: 'gen4',
    name: 'High-temperature gas-cooled reactor',
    shortName: 'HTGR',
    tagline: 'Helium flows through a bed of fuel pebbles that can stand very high temperatures.',
    coolant: 'helium',
  },
  'smr-pwr': {
    pageId: 'smr-pwr',
    family: 'smr',
    name: 'Integral PWR small modular reactor',
    shortName: 'Integral PWR',
    tagline: 'The whole primary circuit fits in one vessel, and the water moves without pumps.',
    coolant: 'light-water',
  },
  'smr-bwr': {
    pageId: 'smr-bwr',
    family: 'smr',
    name: 'Small boiling water reactor',
    shortName: 'Small BWR',
    tagline: 'A small boiling water reactor that moves and cools its water without pumps.',
    coolant: 'light-water',
  },
  'heat-pipe': {
    pageId: 'heat-pipe',
    family: 'smr',
    name: 'Heat-pipe microreactor',
    shortName: 'Heat-pipe',
    tagline: 'Sealed heat pipes carry heat out of a solid core with no pumps.',
    coolant: 'heat-pipe',
  },
  'floating-pwr': {
    pageId: 'floating',
    family: 'marine',
    name: 'Floating plant, KLT-40S type',
    shortName: 'KLT-40S type',
    tagline: 'Two compact pressurised water reactors make power on a barge.',
    coolant: 'light-water',
  },
  'floating-lfr': {
    pageId: 'floating',
    family: 'marine',
    name: 'Floating plant, offshore lead-cooled concept',
    shortName: 'Offshore lead-cooled',
    tagline: 'A concept for a lead-cooled reactor on a floating platform.',
    coolant: 'lead',
  },
}

/** Pages in the order the selector shows them. */
const PAGE_ORDER: readonly PageId[] = [
  'pwr',
  'bwr',
  'phwr',
  'agr',
  'rbmk',
  'sfr',
  'lfr',
  'msr',
  'htgr',
  'smr-pwr',
  'smr-bwr',
  'heat-pipe',
  'floating',
]

export function getReactorMeta(id: ReactorId): ReactorMeta {
  return { id, ...REACTORS[id] }
}

function toPage(id: PageId): PageMeta {
  if (id === 'floating') {
    return {
      id,
      family: 'marine',
      name: 'Floating nuclear power plant',
      shortName: 'Floating plant',
      reactorIds: ['floating-pwr', 'floating-lfr'],
    }
  }
  const { family, name, shortName } = REACTORS[id]
  return { id, family, name, shortName, reactorIds: [id] }
}

export const PAGES: readonly PageMeta[] = PAGE_ORDER.map(toPage)

/** Find a page from the address. Returns undefined for an unknown id. */
export function findPage(id: string | undefined): PageMeta | undefined {
  return PAGES.find((page) => page.id === id)
}
