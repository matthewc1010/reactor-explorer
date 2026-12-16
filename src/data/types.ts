/**
 * The shared contract between reactor data, the physics engine, the UI and the 3D scenes.
 * Only the orchestrator edits this file. It has no runtime code and no React or three.js imports.
 *
 * Units: the engine works in SI units (K, Pa, W, kg/s, s). Two exceptions match normal practice:
 * reactivity is in pcm (1 pcm = 0.00001 dk/k) and boron is in ppm. Levels, flows and positions are
 * fractions from 0 to 1. Convert for display only, with `src/data/units.ts`.
 */

// Identity -----------------------------------------------------------------------------------------

export type FamilyId = 'today' | 'gen4' | 'smr' | 'marine'

export type ReactorId =
  | 'pwr'
  | 'bwr'
  | 'phwr'
  | 'agr'
  | 'rbmk'
  | 'sfr'
  | 'lfr'
  | 'msr'
  | 'htgr'
  | 'smr-pwr'
  | 'smr-bwr'
  | 'heat-pipe'
  | 'floating-pwr'
  | 'floating-lfr'

/** A page in the selector and the part of the address after `/reactor/`. The floating page has two reactors. */
export type PageId = Exclude<ReactorId, 'floating-pwr' | 'floating-lfr'> | 'floating'

export type CoolantId =
  'light-water' | 'heavy-water' | 'co2' | 'helium' | 'sodium' | 'lead' | 'molten-salt' | 'heat-pipe'

export interface ReactorMeta {
  readonly id: ReactorId
  readonly pageId: PageId
  readonly family: FamilyId
  /** Full name, for headings. */
  readonly name: string
  /** Short name, for the selector. */
  readonly shortName: string
  /** One plain sentence. */
  readonly tagline: string
  readonly coolant: CoolantId
}

export interface PageMeta {
  readonly id: PageId
  readonly family: FamilyId
  readonly shortName: string
  readonly name: string
  /** One reactor, or two variants for the floating page. The first is the default. */
  readonly reactorIds: readonly [ReactorId, ...ReactorId[]]
}

// Physics parameters -------------------------------------------------------------------------------

/** One value for each of the six delayed neutron groups, longest lived first. */
export type SixGroups = readonly [number, number, number, number, number, number]

export interface KineticsParams {
  /** Delayed neutron fraction of each group (not pcm). */
  readonly beta: SixGroups
  /** Decay constant of each group, 1/s. */
  readonly lambdaPerS: SixGroups
  /** Prompt neutron generation time, s. */
  readonly promptGenerationTimeS: number
}

/** Rods, or rotating drums. Position is always the fraction withdrawn: 0 is fully in, 1 is fully out. */
export interface RodParams {
  /** Total worth of the rods that the slider moves, as a positive number. */
  readonly worthPcm: number
  /** Extra worth of the shutdown rods that only a SCRAM inserts, as a positive number. */
  readonly shutdownWorthPcm: number
  /** Time for a SCRAM to insert every rod fully, s. */
  readonly scramTimeS: number
}

/** Feedback coefficients. Each acts on the change from the reference point. */
export interface FeedbackParams {
  /** Fuel temperature (Doppler). Must be negative. */
  readonly fuelPcmPerK: number
  /** Average coolant temperature. */
  readonly coolantPcmPerK: number
  /** A separate moderator, such as graphite or heavy water in its own tank. Needs `thermal.moderator`. */
  readonly moderatorPcmPerK?: number
  /** Per 1% of void. Negative for a BWR, positive for an RBMK. Needs `thermal.boiling`. */
  readonly voidPcmPerPercent?: number
  /**
   * Worth of other inputs that act in a straight line, in pcm per engine unit of that input.
   * For example soluble boron: `{ boronPpm: -8 }`.
   */
  readonly linearPcm?: Readonly<Partial<Record<EngineInputId, number>>>
}

export interface ThermalParams {
  readonly ratedPowerW: number
  /** Average fuel temperature at the reference point, K. */
  readonly fuelTemperatureK: number
  /** Coolant at the core inlet at the reference point, K. */
  readonly inletTemperatureK: number
  /** Coolant at the core outlet at the reference point, K. */
  readonly outletTemperatureK: number
  /** Leave out where pressure does not matter. */
  readonly pressurePa?: number
  /**
   * Specific heat of the coolant, J/(kg K). The engine works out the rated mass flow from rated power,
   * this value and the temperature rise, so the reference point always balances. For a boiling core
   * it also adds the latent heat in `boiling`.
   */
  readonly coolantSpecificHeatJPerKgK: number
  readonly fuelHeatCapacityJPerK: number
  /** Coolant inside the core, J/K. */
  readonly coolantHeatCapacityJPerK: number
  /** (centreline - coolant) / (average fuel - coolant). Always above 1. */
  readonly centrelineFactor: number
  /** Time for the coolant to go round the loop and return to the core, s. */
  readonly loopTimeS: number
  /**
   * Temperature of the far side of the steam generator or heat exchanger, K. Heat removal is
   * proportional to load x (average coolant - sink), so the reactor follows the load.
   */
  readonly sinkTemperatureK: number
  readonly flow: FlowParams
  readonly moderator?: ModeratorParams
  readonly boiling?: BoilingParams
  readonly fuelSalt?: FuelSaltParams
  readonly heatPipes?: HeatPipeParams
  readonly passiveCooling?: PassiveCoolingParams
}

export interface FlowParams {
  /** `natural`: there are no pumps, so flow always follows power. */
  readonly mode: 'pumped' | 'natural'
  /** How long pumps take to run down or speed up, as a time constant, s. Not used in `natural` mode. */
  readonly pumpTimeConstantS?: number
  /** Natural circulation flow at 100% power, as a fraction of rated flow. Use 1 in `natural` mode. */
  readonly naturalFractionAtRated: number
  /** Height from the core centre up to the heat sink centre, m. */
  readonly naturalHeightM: number
}

/** A solid or separate moderator with its own temperature. */
export interface ModeratorParams {
  readonly temperatureK: number
  readonly heatCapacityJPerK: number
  /** Fraction of core power made directly in the moderator. */
  readonly heatFraction: number
}

export interface BoilingParams {
  readonly saturationTemperatureK: number
  readonly latentHeatJPerKg: number
  /** Average void in the core at the reference point, 0 to 1. */
  readonly voidFraction: number
  /** Steam mass fraction at the core outlet at the reference point, 0 to 1. */
  readonly exitQuality: number
}

/** Liquid fuel. Some delayed neutron precursors decay outside the core and are lost. */
export interface FuelSaltParams {
  readonly coreTransitTimeS: number
  readonly loopTransitTimeS: number
}

export interface HeatPipeParams {
  readonly count: number
  /** The most heat one pipe can carry, W. */
  readonly maxPowerPerPipeW: number
}

/** Heat that leaves with no pumps and no power, such as an isolation condenser or a vessel wall. */
export interface PassiveCoolingParams {
  readonly conductanceWPerK: number
  readonly ambientTemperatureK: number
}

export interface PowerConversionParams {
  readonly cycle: 'steam-rankine' | 'supercritical-co2' | 'helium-brayton'
  /** Net efficiency as a fraction of the Carnot limit, 0 to 1. */
  readonly carnotFraction: number
  /** Cap on net efficiency, 0 to 1. */
  readonly maxEfficiency: number
  /** Where the cycle rejects heat, K. */
  readonly coldTemperatureK: number
}

export type LimitId =
  | 'fuel-temperature'
  | 'outlet-temperature'
  | 'boiling-margin'
  | 'freezing-margin'
  | 'power'
  | 'void'
  | 'moderator-temperature'
  | 'heat-pipe-load'

/** The numbers behind a warning. The words for it are in `controls.ts`. */
export interface LimitParams {
  readonly id: LimitId
  readonly readout: ReadoutId
  /** `above`: the warning starts when the value goes above the level. */
  readonly direction: 'above' | 'below'
  /** Levels in engine units. */
  readonly amber: number
  readonly red: number
  /** Crossing this level triggers an automatic SCRAM. Leave out for a warning only. */
  readonly scram?: number
}

export interface ReactorPhysics {
  readonly kinetics: KineticsParams
  readonly rods: RodParams
  readonly feedback: FeedbackParams
  readonly thermal: ThermalParams
  readonly power: PowerConversionParams
  readonly limits: readonly LimitParams[]
  /**
   * Every input this reactor uses, at the reference point, in engine units. Reactivity is zero here.
   * Must match the default of the control that sets the input.
   */
  readonly referenceInputs: EngineInputs
}

// Engine -------------------------------------------------------------------------------------------

/** Values a control can set. An engine ignores inputs that are not in its `referenceInputs`. */
export type EngineInputId =
  /** Rods or drums: 0 is fully in, 1 is fully out. */
  | 'rodWithdrawal'
  /** Rods of the second reactor on a two-reactor plant. */
  | 'rodWithdrawalB'
  | 'boronPpm'
  /** Core coolant flow, recirculation flow, circulator speed or fuel salt pump speed, as a fraction of rated. */
  | 'coolantFlow'
  /** Intermediate loop flow as a fraction of rated. */
  | 'intermediateFlow'
  /** Feedwater flow as a fraction of rated. */
  | 'feedwaterFlow'
  | 'inletTemperatureK'
  | 'feedwaterTemperatureK'
  /** Turbine or electrical load as a fraction of rated. */
  | 'load'
  /** PHWR liquid zone level, 0 to 1. */
  | 'liquidZoneLevel'
  /** Pebble circulation rate as a fraction of normal. */
  | 'pebbleCirculation'
  | 'failedHeatPipes'

export type EngineInputs = Readonly<Partial<Record<EngineInputId, number>>>

/** Demonstrations and one-off actions. Each is a shared engine feature, built before the reactor that needs it. */
export type EngineActionId =
  | 'refuel-channel'
  | 'void-lesson'
  | 'loss-of-flow'
  | 'natural-circulation'
  | 'freeze-plug'
  | 'loss-of-cooling'
  | 'isolation-condenser'

export type ReadoutId =
  | 'thermalPower'
  | 'thermalPowerFraction'
  | 'electricalPower'
  | 'efficiency'
  | 'reactivity'
  | 'period'
  | 'fuelCentrelineTemperature'
  | 'fuelTemperature'
  | 'coolantInletTemperature'
  | 'coolantOutletTemperature'
  | 'moderatorTemperature'
  | 'pressure'
  | 'coolantFlow'
  | 'voidFraction'
  | 'decayHeat'
  /** Boiling point minus coolant outlet temperature, K. */
  | 'boilingMargin'
  /** Coolant inlet temperature minus freezing point, K. */
  | 'freezingMargin'
  /** Heat carried by each working pipe as a fraction of its limit. */
  | 'heatPipeLoad'

/** Reactivity of each part and the total, pcm. */
export interface ReactivityBreakdown {
  readonly rods: number
  readonly fuel: number
  readonly coolant: number
  readonly moderator: number
  readonly void: number
  /** Boron and other straight-line inputs. */
  readonly other: number
  readonly total: number
}

export interface ScramState {
  readonly atTimeS: number
  /** `manual`, or the limit that was crossed. */
  readonly cause: 'manual' | LimitId
}

/** Everything the UI and the 3D scenes may read. Plain data, so it can cross a Web Worker. */
export interface EngineSnapshot {
  readonly timeS: number
  /**
   * Values in engine units. A readout that does not apply to this reactor is missing. `period` is
   * Infinity when power is steady and negative when power falls.
   */
  readonly readouts: Readonly<Partial<Record<ReadoutId, number>>>
  readonly reactivityPcm: ReactivityBreakdown
  /** Power from fission alone, as a fraction of rated. Drives the core glow. */
  readonly fissionFraction: number
  /** Where the rods really are, which lags the slider in a SCRAM. 0 is fully in. */
  readonly rodWithdrawal: number
  /** Steam or gas to the turbine as a fraction of rated. Drives the turbine speed. */
  readonly turbineFlowFraction: number
  readonly scram: ScramState | null
  /** Demonstrations that are running. */
  readonly activeActions: readonly EngineActionId[]
}

/** `createEngine(physics: ReactorPhysics): ReactorEngine` in `src/physics/engine.ts`. */
export interface ReactorEngine {
  /** Advance by one fixed step, s. */
  step(dtS: number, inputs: EngineInputs): void
  /** Start a SCRAM. Does nothing if one has already started. */
  scram(cause: ScramState['cause']): void
  /** Start or stop a demonstration. Does nothing if this reactor does not have it. */
  setAction(action: EngineActionId, active: boolean): void
  /** Go back to 100% power at the reference point, at time zero. */
  reset(): void
  snapshot(): EngineSnapshot
}

// Controls and readouts ----------------------------------------------------------------------------

/** Units shown to the user. `src/data/units.ts` converts each one to and from engine units. */
export type DisplayUnit =
  | '%'
  | '°C'
  /** A temperature difference. */
  | 'Δ°C'
  | 'MPa'
  | 'MWt'
  | 'MWe'
  | 'kWt'
  | 'kWe'
  | 'pcm'
  | 'ppm'
  | 's'
  /** Drum angle. 180° is fully out. */
  | '°'
  | 'pipes'

export interface SliderControl {
  readonly kind: 'slider'
  readonly input: EngineInputId
  readonly label: string
  readonly unit: DisplayUnit
  /** min, max, default and step are in the display unit. */
  readonly min: number
  readonly max: number
  readonly default: number
  readonly step: number
  readonly help: string
}

/** A button. A `toggle` stays on until pressed again. A `momentary` one runs once. */
export interface ActionControl {
  readonly kind: 'action'
  readonly action: EngineActionId
  readonly behaviour: 'toggle' | 'momentary'
  readonly label: string
  readonly help: string
}

/** Changes the picture only, such as the sea state. The engine never sees it. */
export interface VisualControl {
  readonly kind: 'visual'
  readonly id: 'seaState'
  readonly label: string
  readonly min: number
  readonly max: number
  readonly default: number
  readonly step: number
  readonly help: string
}

export type ControlDefinition = SliderControl | ActionControl | VisualControl

export interface ReadoutDefinition {
  readonly id: ReadoutId
  readonly label: string
  readonly unit: DisplayUnit
  readonly decimals: number
  readonly help: string
  /** Show a 60 second trend chart. */
  readonly trend?: boolean
}

/** One plain sentence for the status banner at each level. */
export interface LimitMessages {
  readonly amber: string
  readonly red: string
  /** Needed when the limit has a `scram` level. */
  readonly scram?: string
}

export interface ReactorControls {
  readonly controls: readonly ControlDefinition[]
  readonly readouts: readonly ReadoutDefinition[]
  readonly limitMessages: Readonly<Partial<Record<LimitId, LimitMessages>>>
}

// Content ------------------------------------------------------------------------------------------

/**
 * Plain text for the user. Mark a glossary term as `[[term]]`, or as `[[term|words to show]]`.
 * No HTML and no Markdown.
 */
export type RichText = string

export interface Source {
  readonly id: string
  readonly title: string
  readonly publisher: string
  readonly url: string
  /** The date the link was checked, as YYYY-MM-DD. */
  readonly checked: string
}

/** A fact needs at least one source, or must say that it is approximate. It can have both. */
export type Evidence =
  | { readonly sourceIds: readonly [string, ...string[]]; readonly approximate?: boolean }
  | { readonly sourceIds?: undefined; readonly approximate: true }

export type TextFact = Evidence & {
  readonly text: string
  /** For facts that change, the date they were checked, as YYYY-MM-DD. */
  readonly asOf?: string
}

/** A fact with a number that the comparison page can also use. */
export type QuantityFact = TextFact & {
  /** The typical value, in the unit named by the field. `text` is what the fact card shows. */
  readonly value: number
}

export type NeutronSpectrum = 'thermal' | 'epithermal' | 'fast'

export interface FactCard {
  readonly coolant: TextFact
  readonly moderator: TextFact
  readonly fuel: TextFact
  readonly enrichment: TextFact
  readonly spectrum: TextFact & { readonly value: NeutronSpectrum }
  readonly outletTemperatureC: QuantityFact
  readonly pressureMPa: QuantityFact
  readonly efficiencyPercent: QuantityFact
  readonly sizeMWe: QuantityFact
  readonly powerDensityMWPerM3: QuantityFact
  readonly firstOperation: TextFact
  readonly examplePlants: TextFact
  /** Leave out where it does not apply. */
  readonly operatingToday?: TextFact
}

/** A part of the 3D model. The scene uses the id. The label shows on hover. */
export interface ComponentInfo {
  readonly id: string
  readonly label: string
  /** One plain sentence. */
  readonly description: string
}

export interface ExplainerBlock {
  readonly title: string
  readonly body: RichText
  readonly sourceIds?: readonly string[]
}

export interface HeatPathStep extends ExplainerBlock {
  /** The 3D part to focus on. */
  readonly componentId: string
}

export interface Experiment {
  readonly title: string
  readonly steps: readonly RichText[]
  /** What to watch, and why it happens. */
  readonly explanation: RichText
}

export interface ReactorContent {
  readonly components: readonly ComponentInfo[]
  readonly inOneSentence: RichText
  readonly howItWorks: readonly HeatPathStep[]
  readonly keyIdeas: readonly ExplainerBlock[]
  readonly safetyFeatures: readonly ExplainerBlock[]
  readonly knownWeaknesses: readonly ExplainerBlock[]
  readonly strengths: readonly RichText[]
  readonly challenges: readonly RichText[]
  readonly facts: FactCard
  readonly experiments: readonly Experiment[]
  readonly sources: readonly Source[]
}

// One reactor --------------------------------------------------------------------------------------

export interface ReactorData {
  readonly meta: ReactorMeta
  readonly physics: ReactorPhysics
  readonly controls: ReactorControls
  readonly content: ReactorContent
}
