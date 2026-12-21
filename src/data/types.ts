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
  /**
   * Constant neutron source, as a fraction of the full-power neutron population per second. It keeps
   * power from falling without limit in a long shutdown, so a restart takes a realistic time. Leave
   * out for the engine's shared default. That default is a fixed share f = S x Λ = 1e-10 of the fission
   * neutrons made at rated power, so in 1/s it is 1e-10 / `promptGenerationTimeS` and differs between
   * designs. Every design then shuts down to the same level for the same reactivity.
   */
  readonly neutronSourcePerS?: number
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
  /** A moderator with its own temperature: graphite, or heavy water in a tank. Needs `thermal.moderator`. */
  readonly moderatorPcmPerK?: number
  /** Per 1% of void. Negative for a BWR, positive for an RBMK. Needs a boiling loop. */
  readonly voidPcmPerPercent?: number
  /**
   * Worth of other inputs that act in a straight line, in pcm per engine unit of that input.
   * For example soluble boron: `{ boronPpm: -8 }`.
   */
  readonly linearPcm?: Readonly<Partial<Record<EngineInputId, number>>>
}

/**
 * The heat path: fuel, then coolant loop or heat pipes, then the heat sink.
 *
 * Rules for the engine:
 * - Every conductance comes from the reference point, so heat made always equals heat removed there.
 * - Heat removed = rated power x load x (T - sink) / (T - sink at the reference point), where T is the
 *   average coolant temperature, or the pipe temperature for heat pipes. `intermediateFlow` and
 *   `feedwaterFlow` multiply it in the same way as `load`.
 * - In a coolant loop, heat removed is never more than core mass flow x specific heat x (outlet - sink),
 *   so the water cannot leave the heat exchanger colder than the sink. That cap is zero, not negative,
 *   when the outlet is colder than the sink. Heat from the sink into colder water follows the rule above.
 * - The inlet temperature is a result, not a fixed value. The `inletTemperatureK` input shifts the
 *   sink by (input - reference), and the real inlet follows. `feedwaterTemperatureK` does the same.
 *   The readout shows the real inlet.
 * - Heat transfer from solid fuel to coolant rises with flow to the power 0.8.
 * - A moderator with its `own-circuit` takes its share of the heat away separately, so the loop
 *   removes the rest: rated power x (1 - moderator heat fraction) at the reference point.
 *
 * Loop and turbine:
 * - The water outside the core is one mixed volume. It holds (rated mass flow x specific heat x
 *   `loopTimeS`) joules per kelvin, gains heat from the core outlet flow and loses the heat removed. Its
 *   temperature is the core inlet temperature.
 * - `turbineFlowFraction` is heat removed / rated power. Electrical power is heat removed x efficiency.
 * - A SCRAM trips the turbine: both fade to zero with a time constant of 5 s, and so does efficiency.
 *   Heat removal carries on as before, because steam goes straight to the condenser.
 *
 * Decay heat, as a fraction of rated power:
 * - It is stored in groups. Each one moves towards (its share x fission rate) at its own speed, so there
 *   is no special case for a SCRAM, and heat also stays after a slow shutdown with the rods.
 * - The shares add up to d = 0.0622 x (1 - (1 + T)^-0.2), where T is `operatingTimeS`. This is Way-Wigner
 *   at 1 s.
 * - Shares and speeds are fitted so that, if fission stops at once at the reference point, decay heat
 *   stays within 5% of Way-Wigner, 0.0622 x (t^-0.2 - (t + T)^-0.2), from 1 s to 24 hours.
 */
export interface ThermalParams {
  /** Heat made in one reactor at the reference point, including decay heat, W. */
  readonly ratedPowerW: number
  readonly fuel: SolidFuelParams | LiquidFuelParams
  readonly cooling: CoolantLoopParams | HeatPipeParams
  /** The far side of the steam generator or heat exchanger, or the condenser side of heat pipes, K. */
  readonly sinkTemperatureK: number
  readonly moderator?: ModeratorParams
  readonly passiveCooling?: PassiveCoolingParams
}

export interface SolidFuelParams {
  readonly kind: 'solid'
  /** Average fuel temperature at the reference point, K. */
  readonly temperatureK: number
  readonly heatCapacityJPerK: number
  /** (centreline - coolant) / (average fuel - coolant). Always above 1. */
  readonly centrelineFactor: number
}

/**
 * The fuel is dissolved in the coolant, so they share one temperature and one heat capacity, both
 * taken from the loop. Fuel feedback acts on the average coolant temperature. Some delayed neutron
 * precursors decay outside the core: the time spent there is the loop's `loopTimeS`.
 */
export interface LiquidFuelParams {
  readonly kind: 'liquid'
  /** Time for the salt to pass through the core at rated flow, s. */
  readonly coreTransitTimeS: number
}

export interface CoolantLoopParams {
  readonly kind: 'loop'
  /** Coolant at the core inlet at the reference point, K. */
  readonly inletTemperatureK: number
  /** Coolant at the core outlet at the reference point, K. The saturation temperature if it boils. */
  readonly outletTemperatureK: number
  /** Leave out where pressure does not matter. */
  readonly pressurePa?: number
  /** Needed for the `boilingMargin` readout and for a boiling core. */
  readonly saturationTemperatureK?: number
  /** Needed for the `freezingMargin` readout. */
  readonly freezingTemperatureK?: number
  /**
   * J/(kg K). The engine works out the rated mass flow from rated power, this value and the
   * temperature rise. For a boiling core it adds exit quality x latent heat.
   */
  readonly specificHeatJPerKgK: number
  /** Coolant inside the core, J/K. */
  readonly coreHeatCapacityJPerK: number
  /** Time for coolant to leave the core, go round the loop and come back at rated flow, s. */
  readonly loopTimeS: number
  readonly flow: PumpedFlowParams | NaturalFlowParams
  readonly boiling?: BoilingParams
}

/**
 * Natural circulation balances buoyancy with friction:
 * flow^3 = power x (density difference x g x height) / (pressure loss at rated flow),
 * with flow and power as fractions of rated. Power here is total heat, including decay heat. In a
 * pumped loop, core flow is the larger of the pump flow and the natural circulation flow.
 */
interface BuoyancyParams {
  /** Height from the core centre up to the heat sink centre, m. */
  readonly heightM: number
  /** Cold leg density minus hot leg density at the reference point, kg/m3. */
  readonly densityDifferenceKgPerM3: number
}

export interface PumpedFlowParams extends BuoyancyParams {
  readonly mode: 'pumped'
  /** How long pumps take to run down or speed up, as a time constant, s. */
  readonly pumpTimeConstantS: number
  /** Pressure loss round the loop at rated flow, Pa. Sets how much flow is left with the pumps off. */
  readonly pressureLossPa: number
}

/** No pumps. Buoyancy makes the rated flow at 100% power, so the pressure loss equals it there. */
export interface NaturalFlowParams extends BuoyancyParams {
  readonly mode: 'natural'
}

/** A solid or separate moderator with its own temperature. */
export interface ModeratorParams {
  readonly temperatureK: number
  readonly heatCapacityJPerK: number
  /** Fraction of core power made directly in the moderator. */
  readonly heatFraction: number
  /** `coolant`: heat goes to the core coolant (graphite). `own-circuit`: heat leaves separately (PHWR). */
  readonly cooledBy: 'coolant' | 'own-circuit'
}

export interface BoilingParams {
  readonly latentHeatJPerKg: number
  /** Average void in the core at the reference point, 0 to 1. */
  readonly voidFraction: number
  /** Steam mass fraction at the core outlet at the reference point, 0 to 1. */
  readonly exitQuality: number
}

/** A solid core with no coolant loop. The outlet temperature readout shows the pipe temperature. */
export interface HeatPipeParams {
  readonly kind: 'heat-pipes'
  readonly count: number
  /** Pipe temperature at the reference point, K. */
  readonly temperatureK: number
  /** Heat capacity of all the pipes, J/K. */
  readonly heatCapacityJPerK: number
  /** The most heat one pipe can carry, W. */
  readonly maxPowerPerPipeW: number
}

/**
 * Heat that leaves with no pumps and no power, such as an isolation condenser or a vessel wall. It
 * acts only while a demonstration that uses it is running. It cools the moderator if it has its own
 * temperature, and the coolant if not.
 */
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
  /** Coolant flow too low. */
  | 'coolant-flow'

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
  /** Time at full power before the simulation starts, s. Sets how fast decay heat fades. */
  readonly operatingTimeS: number
  /**
   * How fast an input can change, in engine units per second. Rods cannot jump, and boron takes time to
   * mix. The engine moves each input towards the slider at this speed. Leave one out to change it at once.
   * A SCRAM ignores it. Coolant flow has its own pump time constant.
   */
  readonly inputRatesPerS?: Readonly<Partial<Record<EngineInputId, number>>>
  /** Demonstrations this reactor has. */
  readonly actions?: readonly EngineActionId[]
  /** Identical reactors on one plant. All parameters are for one of them, and each runs its own engine. */
  readonly unitCount?: 2
  /**
   * Every input this reactor uses, at the reference point, in engine units. Reactivity is zero here.
   * Must match the default of the control that sets the input. Flows and load are 1 here.
   */
  readonly referenceInputs: EngineInputs
}

// Engine -------------------------------------------------------------------------------------------

/**
 * Values a control can set. An engine ignores inputs that are not in its `referenceInputs`, and uses
 * the reference value for any that are missing from a step.
 */
export type EngineInputId =
  /** Rods or drums: 0 is fully in, 1 is fully out. */
  | 'rodWithdrawal'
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
  /** All heat made in the core: fission and decay heat. */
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
   * Values in engine units. A readout that does not apply to this reactor is missing. `period` follows
   * the fission rate. It is negative when power falls, and Infinity when it would be over 100,000 s.
   */
  readonly readouts: Readonly<Partial<Record<ReadoutId, number>>>
  readonly reactivityPcm: ReactivityBreakdown
  /**
   * Fission rate compared with the reference point, where it is 1. Drives the core glow. With d as the
   * decay heat share at the reference point: thermal power fraction = (1 - d) x this + decay heat.
   * d is the Way-Wigner value one second after shutdown.
   */
  readonly fissionFraction: number
  /** Where the rods really are, which lags the slider in a SCRAM. 0 is fully in. */
  readonly rodWithdrawal: number
  /** Shutdown rods: 1 is fully out, and a SCRAM takes them to 0. */
  readonly shutdownRodWithdrawal: number
  /** Steam or gas to the turbine as a fraction of rated. Zero after a SCRAM. Drives the turbine speed. */
  readonly turbineFlowFraction: number
  readonly scram: ScramState | null
  /** The inputs the engine is using now. They lag the sliders, because of `inputRatesPerS`. */
  readonly inputs: EngineInputs
  /** Demonstrations that are running. */
  readonly activeActions: readonly EngineActionId[]
}

/**
 * One reactor. `createEngine(physics: ReactorPhysics): ReactorEngine` is in `src/physics/engine.ts`.
 * The engine checks its own limits in `step` and starts an automatic SCRAM when one is crossed.
 */
export interface ReactorEngine {
  /** Advance by one fixed step, s. */
  step(dtS: number, inputs: EngineInputs): void
  /** Start a SCRAM. Does nothing if one has already started. */
  scram(cause: ScramState['cause']): void
  /** Start or stop a demonstration. Does nothing if this reactor does not have it. */
  setAction(action: EngineActionId, active: boolean): void
  /** Go back to 100% power at the reference point, at time zero. */
  reset(): void
  /** A new object each time, safe to keep. Call it once per frame, not once per step. */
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
  /** Which reactor it controls when `unitCount` is 2. Leave out to control both. */
  readonly unitIndex?: 0 | 1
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
