import type { CoolantId, DisplayUnit, LimitId, PageMeta } from '../data/types'
import type { Speed } from '../store/simulation'

/** Text for the site frame and the placeholders. Reactor names and facts come from `src/data/`. */

export const SITE = {
  name: 'Reactor Explorer',
  repoUrl: 'https://github.com/matthewc1010/reactor-explorer',
  disclaimer: 'Educational model, not for engineering use.',
  loading: 'Loading the page',
} as const

export const NAV = {
  skip: 'Skip to the content',
  home: 'Home',
  compare: 'Compare',
  basics: 'Nuclear basics',
  glossary: 'Glossary',
  github: 'GitHub',
  siteLinks: 'Site',
  moreLinks: 'More pages',
  reactors: 'Reactors',
  chooseReactor: 'Choose a reactor.',
  currentReactor: 'Now showing:',
} as const

export const COOLANT_NAMES: Readonly<Record<CoolantId, string>> = {
  'light-water': 'Light water',
  'heavy-water': 'Heavy water',
  co2: 'Carbon dioxide gas',
  helium: 'Helium gas',
  sodium: 'Liquid sodium',
  lead: 'Molten lead',
  'molten-salt': 'Molten salt',
  'heat-pipe': 'Heat pipes',
}

export const HOME = {
  title: 'How different nuclear reactors work',
  intro:
    'Pick a reactor to open its page. Each one will have a 3D cutaway you can turn, controls that change how it runs, and a plain explanation of the physics.',
  status: 'The site is still being built. The pressurised water reactor comes first.',
} as const

export const NOT_FOUND = {
  title: 'Page not found',
  text: 'Nothing on this site has this address:',
  help: 'It may be mistyped, or the page may have moved. Every reactor is listed here.',
  home: 'Go to the home page',
} as const

export const SITE_PAGES = {
  compare: {
    title: 'Compare reactors',
    text: 'A table and charts will compare temperature, pressure, efficiency, power density and size across every reactor. This page comes in Phase 6 of the build.',
  },
  basics: {
    title: 'Nuclear basics',
    text: 'A short visual guide to fission, chain reactions, moderation, feedback and decay heat. This page comes in Phase 6 of the build.',
  },
  glossary: {
    title: 'Glossary',
    text: 'Plain meanings for the terms used on this site. This page comes in Phase 6 of the build.',
  },
} as const

export const UNITS: Readonly<Record<DisplayUnit, { symbol: string; spoken: string }>> = {
  '%': { symbol: '%', spoken: 'percent' },
  '°C': { symbol: '°C', spoken: 'degrees Celsius' },
  'Δ°C': { symbol: '°C', spoken: 'degrees Celsius' },
  MPa: { symbol: 'MPa', spoken: 'megapascals' },
  MWt: { symbol: 'MWt', spoken: 'megawatts of heat' },
  MWe: { symbol: 'MWe', spoken: 'megawatts of electricity' },
  kWt: { symbol: 'kWt', spoken: 'kilowatts of heat' },
  kWe: { symbol: 'kWe', spoken: 'kilowatts of electricity' },
  pcm: { symbol: 'pcm', spoken: 'pcm' },
  ppm: { symbol: 'ppm', spoken: 'parts per million' },
  s: { symbol: 's', spoken: 'seconds' },
  '°': { symbol: '°', spoken: 'degrees' },
  pipes: { symbol: 'pipes', spoken: 'pipes' },
}

export const CONTROLS = {
  on: 'On',
  off: 'Off',
  running: 'Running',
  scram: 'SCRAM',
  scramHelp: 'Emergency shutdown. Drops every control rod.',
  scrammed: 'Shut down',
  actual: 'now',
  normalSetting: 'Normal setting:',
  /** Read out after a slider's label, so that its name says the unit. */
  inUnit: (spoken: string) => `, in ${spoken}`,
} as const

/** The view switches. They change the picture only, never the simulation. */
export const VIEW = {
  title: 'View',
  labels: 'Show labels',
  labelsHelp: 'Names the main parts of the 3D model.',
  lowGraphics: 'Low graphics',
  lowGraphicsHelp:
    'Turns off the glow and uses less detail, for a slower computer or phone. Phones start with it on.',
} as const

export const READOUTS = {
  missing: 'No data',
  steady: 'Steady',
  limit: { above: { amber: 'High', red: 'Too high' }, below: { amber: 'Low', red: 'Too low' } },
  trend: (label: string) => `${label}: trend chart`,
  trendCovers: (time: string) => `Last ${time}`,
  /** Read instead of the short label above, with the time in words. */
  trendCoversSpoken: (time: string) => `The chart covers the last ${time} of simulated time.`,
  trendEnd: 'Now',
  /** Reactivity divided by the delayed neutron fraction. One dollar makes the reactor prompt critical. */
  dollars: { symbol: '$', spoken: 'dollars' },
} as const

/** Units for a length of time, as `formatDuration` writes it. */
export const DURATION_UNITS = {
  s: { symbol: 's', one: 'second', many: 'seconds' },
  min: { symbol: 'min', one: 'minute', many: 'minutes' },
  h: { symbol: 'h', one: 'hour', many: 'hours' },
} as const

/**
 * Readouts that the UI works out from a limit: how far a value is from the level that shuts the
 * reactor down (or from the red level, if the limit has no SCRAM). The margin turns amber and red
 * together with the value itself.
 */
export const LIMIT_MARGINS: Readonly<Partial<Record<LimitId, { label: string; help: string }>>> = {
  'fuel-temperature': {
    label: 'Margin to fuel limit',
    help: 'How far the hottest part of the fuel is below the temperature at which the reactor shuts itself down.',
  },
}

/** The readings that matter once the reactor has shut down. */
export const AFTER_SCRAM = {
  title: 'After the shutdown',
  since: 'Time since shutdown',
  text: 'Fission has almost stopped. Decay heat from the fuel still has to be removed.',
} as const

export const STATUS = {
  level: {
    normal: 'Normal',
    amber: 'Warning',
    red: 'Danger',
    unknown: 'No data',
    scram: 'Shut down',
  },
  normal: 'Every reading is inside its normal range.',
  limit: 'A reading is past its limit.',
  missing: 'A reading that has a limit is missing, so the state of the reactor is not known.',
  manualScram: 'You shut the reactor down. Decay heat still needs cooling.',
  automaticScram: 'The reactor shut itself down because a limit was crossed.',
} as const

export const SIMULATION = {
  speed: 'Simulation speed',
  /** The spoken form starts with the label, so a voice command can use what it sees. */
  speeds: {
    0: { label: 'Pause', spoken: 'Pause' },
    1: { label: '1x', spoken: '1x, real time' },
    10: { label: '10x', spoken: '10x, ten times faster' },
    60: { label: '60x', spoken: '60x, sixty times faster' },
  } satisfies Readonly<Record<Speed, { label: string; spoken: string }>>,
  time: 'Simulated time',
  reset: 'Reset to normal operation',
  resetHelp:
    'Puts every control back to its normal setting and restarts the reactor at full power.',
  readouts: 'Readings',
  controls: 'Reactor controls',
} as const

/** The build phase in `ROADMAP.md` that fills in each reactor page. */
export function buildPhase(page: PageMeta): number {
  if (page.id === 'pwr') return 2
  return { today: 3, gen4: 4, smr: 5, marine: 5 }[page.family]
}

export const REACTOR_PAGE = {
  coolant: 'Coolant',
  variant: 'Plant type',
  canvasSoon: (phase: number) => `The 3D model comes in Phase ${phase}`,
  canvasLoading: 'Loading the 3D model',
  canvasFailed: 'The 3D view could not start in this browser, but the controls still work.',
  controls: 'Controls',
  controlsSoon: (phase: number) => `The controls come in Phase ${phase} of the build.`,
  controlsPlan: [
    {
      title: 'Live readouts',
      text: 'Power, temperatures, efficiency and the margin to each limit.',
    },
    { title: 'Reactor controls', text: 'Sliders for the settings that matter for this design.' },
    { title: 'Shutdown and time', text: 'SCRAM, reset to normal operation and simulation speed.' },
  ],
  explainer: 'How it works',
  explainerSoon: (phase: number) => `The full explainer comes in Phase ${phase} of the build.`,
  explainerPlan: [
    { title: 'The path of heat', text: 'Step by step, from fission to electricity.' },
    { title: 'Key ideas', text: 'The physics behind the main design choices.' },
    { title: 'Safety features', text: 'What protects the reactor, and its known weaknesses.' },
    { title: 'Strengths and challenges', text: 'A short, balanced list.' },
    { title: 'Fact card', text: 'Fuel, pressure, temperature, efficiency and size.' },
    { title: 'Try this', text: 'Guided experiments with the controls.' },
    { title: 'Sources', text: 'Where each fact comes from.' },
  ],
} as const
