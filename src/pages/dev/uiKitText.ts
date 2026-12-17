import type {
  ActionControl,
  LimitParams,
  ReadoutDefinition,
  SliderControl,
  VisualControl,
} from '../../data/types'

/** Text and made-up definitions for the UI kit page. */

export const UI_KIT = {
  title: 'UI kit',
  intro:
    'Every interface component in every state. This page is for building and checking the site.',
  sample: 'Sample data. These numbers are made up. They do not come from a physics model.',
  panel: 'Control panel',
  panelNote:
    'On phones this is a bottom sheet. The SCRAM button stays in its header when the sheet is closed.',
  trends: 'Trend charts',
  run: 'Run the sample signal',
  fast: 'Ten times faster',
  fastest: 'Sixty times faster',
  reset: 'Reset to normal operation',
  readouts: 'Readouts',
  rows: 'Rows',
  large: 'Large',
  banners: 'Status banner',
  sliders: 'Sliders',
  buttons: 'Buttons and switches',
  button: 'Button',
  buttonOff: 'Button, not available',
  scramReady: 'SCRAM, ready',
  scramDone: 'SCRAM, after a shutdown',
  glass: 'Glass panel',
  glassText: 'Thin lines and a slight blur over whatever is behind it.',
  glassBehind: 'This text sits behind the panel, so the blur has something to work on.',
  variants: 'Variant switch',
  colours: 'Colours',
  coolants: 'Coolant accents',
  heat: 'Heat scale, cool to hot',
  statusColours: 'Status',
  type: 'Type and glass',
  heading: 'Heading in IBM Plex Sans',
  body: 'Body text is plain and easy to read. Greek letters work too: β, ρ, Δ, λ, α.',
  mono: '0123456789 β ρ Δ',
} as const

const temperature = {
  id: 'coolantOutletTemperature',
  unit: '°C',
  decimals: 0,
  help: 'This is the help text for a readout.',
} as const
const margin = { ...temperature, id: 'boilingMargin', unit: 'Δ°C' } as const
const period = { ...temperature, id: 'period', unit: 's' } as const
const reactivity = { ...temperature, id: 'reactivity', unit: 'pcm' } as const

export const EXAMPLE_LIMITS: readonly LimitParams[] = [
  {
    id: 'outlet-temperature',
    readout: 'coolantOutletTemperature',
    direction: 'above',
    amber: 600,
    red: 610,
  },
  { id: 'boiling-margin', readout: 'boilingMargin', direction: 'below', amber: 12, red: 5 },
]

/** Fixed values in engine units. */
export const READOUT_STATES: readonly {
  readonly definition: ReadoutDefinition
  readonly value: number | undefined
}[] = [
  { definition: { ...temperature, label: 'Normal' }, value: 595 },
  { definition: { ...temperature, label: 'Amber, high' }, value: 605 },
  { definition: { ...temperature, label: 'Red, high' }, value: 615 },
  { definition: { ...margin, label: 'Amber, low' }, value: 9 },
  { definition: { ...margin, label: 'Red, low' }, value: 3 },
  { definition: { ...temperature, label: 'Missing value' }, value: undefined },
  { definition: { ...period, label: 'Period, steady' }, value: Infinity },
  { definition: { ...period, label: 'Period, falling' }, value: -80 },
  { definition: { ...reactivity, label: 'Reactivity, plus' }, value: 12 },
  { definition: { ...reactivity, label: 'Reactivity, minus' }, value: -6500 },
]

const slider: SliderControl = {
  kind: 'slider',
  input: 'rodWithdrawal',
  label: '',
  unit: '%',
  min: 0,
  max: 100,
  default: 70,
  step: 1,
  help: 'The thin line marks the normal setting.',
}

/** Values are in display units. */
export const SLIDER_STATES: readonly {
  readonly control: SliderControl
  readonly start: number
  readonly actual?: number
  readonly disabled?: boolean
}[] = [
  { control: { ...slider, label: 'At its normal setting' }, start: 70 },
  {
    control: {
      ...slider,
      label: 'Still moving',
      help: 'The arrow and the small number show where the rods are now.',
    },
    start: 80,
    actual: 46,
  },
  { control: { ...slider, label: 'At its lowest' }, start: 0 },
  { control: { ...slider, label: 'At its highest' }, start: 100 },
  {
    control: {
      ...slider,
      label: 'Half steps',
      unit: '°C',
      min: 270,
      max: 300,
      default: 292,
      step: 0.5,
    },
    start: 285.5,
  },
  { control: { ...slider, label: 'Not available' }, start: 40, disabled: true },
]

export const SEA_STATE: VisualControl = {
  kind: 'visual',
  id: 'seaState',
  label: 'Visual control, no unit',
  min: 0,
  max: 6,
  default: 2,
  step: 1,
  help: 'Changes the picture only. The engine never sees it.',
}

export const SAMPLE_ACTIONS: readonly ActionControl[] = [
  {
    kind: 'action',
    action: 'loss-of-flow',
    behaviour: 'toggle',
    label: 'Action that stays on',
    help: 'A demonstration that runs until it is switched off.',
  },
  {
    kind: 'action',
    action: 'refuel-channel',
    behaviour: 'momentary',
    label: 'Action that runs once',
    help: 'Not available while it runs.',
  },
]
