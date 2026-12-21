import type { EngineInputId, ReactorPhysics } from '../../types'

/**
 * A generic large four-loop pressurized water reactor of about 3400 MWt. It is not one company's
 * plant: the numbers are typical of the four-loop plants built in the 1970s and 1980s.
 *
 * Main sources:
 * - [HRTD 1.2] USNRC Technical Training Center, Westinghouse Technology Systems Manual, section 1.2,
 *   "Overview of Pressurized Water Reactor Systems" (ML11223A195). Its sliding average temperature
 *   program: at full power the hot leg is 617 °F (325 °C), the cold leg 556 °F (291 °C), the average
 *   585 °F (307 °C), and the steam 541 °F (283 °C) at 950 psig.
 * - [HRTD 2.1] The same manual, section 2.1, "Reactor Physics Review" (ML11223A207). It uses a
 *   moderator temperature coefficient of -20 pcm/°F as its example.
 * - [HRTD 3.2] The same manual, section 3.2, "Reactor Coolant System" (ML11223A213). Four pumps of
 *   88 500 gpm each with a discharge head of 277 ft, and a flywheel on each pump to make the flow
 *   coast down slowly.
 * - [HRTD 9.1] The same manual, section 9.1, "Excore Nuclear Instrumentation" (ML11223A263).
 * - [IAPWS] Water properties from the IAPWS-IF97 steam tables, worked out with the `iapws` Python
 *   package: boiling point 344.8 °C at 15.5 MPa, density 742 kg/m3 at 292 °C and 667 kg/m3 at 325 °C,
 *   and mean specific heat 5744 J/(kg K) from 292 °C to 325 °C, all at 15.5 MPa.
 * - [Keepin] G. R. Keepin, "Physics of Nuclear Kinetics", Addison-Wesley, 1965: six delayed neutron
 *   groups for thermal fission of U-235.
 * - [NRC TTC] USNRC Technical Training Center, reactor concepts material on PWR systems
 *   (ML24011A028): four-loop plants have 193 fuel assemblies and give 950 to 1250 MWe.
 *
 * Simplifications that a reader should know:
 * - The engine keeps the far side of the steam generators at a fixed temperature. So at zero power
 *   the coolant cools to the steam temperature (283 °C), not to a real plant's no-load 292 °C, and
 *   the coolant temperature changes more with power than in a real plant. To keep the total power
 *   defect realistic, the fuel temperature here is the effective (Doppler) temperature, which is
 *   lower than the true average [HRTD 2.1], and the Doppler coefficient sits at the low end.
 * - Rods, boron, the inlet and the turbine move faster than in a real plant, so that a user can see
 *   them act (see `inputRatesPerS`).
 */

/** Reactivity of the slider rods from fully in to fully out, pcm. */
const ROD_WORTH_PCM = 3500

export const physics: ReactorPhysics = {
  kinetics: {
    // [Keepin], U-235 thermal fission. A real core's beta falls from about 0.0065 towards 0.005 over
    // a cycle as plutonium builds up; this model keeps the fresh fuel value.
    beta: [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273],
    lambdaPerS: [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01],
    // Approximate. Light water reactors have prompt generation times of about 1e-5 to 3e-5 s.
    promptGenerationTimeS: 2e-5,
    // Approximate: the engine's shared source share, 1e-10, divided by the generation time
    // (1e-10 / 2e-5 s). It gives about 2e-9 of full power at -5000 pcm, about 200 counts each second
    // on the source range instruments [HRTD 9.1]. See DEFAULT_SOURCE_SHARE in src/physics/kinetics.ts.
    neutronSourcePerS: 5e-6,
  },
  rods: {
    // Approximate. The control banks that the slider moves. The engine's S-shaped worth curve puts
    // most of it in the middle of the core, so at the 88% default only about 40 pcm is left to pull.
    // With the rods fully in, boron at its default and the core cooled after a shutdown, the core is
    // about 1800 pcm below critical. Real plants need a shutdown margin of at least about 1300 to
    // 1800 pcm, counting every rod.
    worthPcm: ROD_WORTH_PCM,
    // Approximate. The shutdown banks, which only a SCRAM inserts. Both together are about 7000 pcm
    // from the reference point, in the range of a real full rod insertion.
    shutdownWorthPcm: 3500,
    // Approximate. Real rod drop times are under about 2.7 s, to the dashpot.
    scramTimeS: 2.5,
  },
  feedback: {
    // Approximate. Doppler coefficient against the effective fuel temperature, at the low end of the
    // usual -2 to -4 pcm/K, because the engine overstates how fuel temperature moves with flow (see
    // the note at the top). It gives a Doppler power defect of about 600 pcm.
    fuelPcmPerK: -2,
    // Approximate. -22 pcm/°F, near the -20 pcm/°F example in [HRTD 2.1], for the middle of a cycle.
    // The total power defect, coolant and Doppler together, is about 1700 pcm from zero to full power.
    coolantPcmPerK: -40,
    // Approximate. Soluble boron is worth about -7 to -10 pcm/ppm in a hot core.
    linearPcm: { boronPpm: -8 },
  },
  thermal: {
    // Approximate. Four-loop plants are rated at about 3400 to 3600 MWt.
    ratedPowerW: 3400e6,
    fuel: {
      kind: 'solid',
      // Approximate. Effective fuel temperature for Doppler feedback at full power, 607 °C. The average
      // pellet temperature is somewhat higher, about 630 to 700 °C at the average linear heat rate of
      // about 17.8 kW/m (3400 MWt over 193 x 264 rods of 3.66 m).
      temperatureK: 880,
      // Approximate. About 101 t of UO2 (193 assemblies of about 0.46 t of uranium) at about
      // 305 J/(kg K) near 900 K.
      heatCapacityJPerK: 3.1e7,
      // Approximate. (centreline - coolant) / (fuel - coolant), for a core average centreline of about
      // 1150 K (877 °C) at full power. The hottest pellets in the core run much hotter.
      centrelineFactor: 1.9,
    },
    cooling: {
      kind: 'loop',
      // 292 °C. [HRTD 1.2] gives 291 °C; the controls show whole degrees.
      inletTemperatureK: 565.15,
      // 325 °C [HRTD 1.2].
      outletTemperatureK: 598.15,
      // Approximate. 15.5 MPa, about 2250 psia (2235 psig), the usual normal operating pressure of these
      // plants. The manual sections cited above do not state it, so it rests on general knowledge.
      pressurePa: 15.5e6,
      // 344.8 °C at 15.5 MPa [IAPWS].
      saturationTemperatureK: 617.94,
      // Mean value from 292 °C to 325 °C at 15.5 MPa [IAPWS]. With the 33 K rise it gives a core flow of
      // about 17 900 kg/s; four pumps of 88 500 gpm at 742 kg/m3 give about 16 600 kg/s [HRTD 3.2].
      specificHeatJPerKgK: 5744,
      // Approximate. About 13.5 t of water in the core (193 assemblies of 21.5 cm square, 3.66 m tall,
      // about 58% water, at 711 kg/m3), times the specific heat.
      coreHeatCapacityJPerK: 7.7e7,
      // Approximate. About 230 t of water outside the core (a loop volume of about 340 m3), divided
      // by the core flow.
      loopTimeS: 13,
      flow: {
        mode: 'pumped',
        // Approximate. The flywheels make the flow coast down over tens of seconds [HRTD 3.2].
        pumpTimeConstantS: 15,
        // A pump head of 277 ft (84.4 m) of water at 742 kg/m3 [HRTD 3.2, IAPWS]: about 0.61 MPa.
        pressureLossPa: 6.1e5,
        // Approximate. Height from the core centre up to the steam generator tube bundle centre.
        heightM: 10,
        // Cold leg 742 kg/m3 minus hot leg 667 kg/m3 [IAPWS].
        densityDifferenceKgPerM3: 76,
      },
    },
    // 283 °C, the steam temperature at full power [HRTD 1.2].
    sinkTemperatureK: 555.95,
  },
  power: {
    cycle: 'steam-rankine',
    // Approximate. Chosen to give 33% net efficiency at the 325 °C outlet: 0.67 x (1 - 303.15 / 598.15).
    // That is about 1120 MWe, inside the 950 to 1250 MWe of these plants [NRC TTC].
    carnotFraction: 0.67,
    // Approximate. A cap a little above the 33% reached here, so that it only acts if the outlet runs
    // far hotter than a PWR's. Light water plants reach at most about 34 to 36% net.
    maxEfficiency: 0.36,
    // Approximate. Condenser at about 30 °C.
    coldTemperatureK: 303.15,
  },
  limits: [
    {
      id: 'power',
      readout: 'thermalPowerFraction',
      direction: 'above',
      // Approximate, chosen for the display: amber at 104% and red at 107% of rated, so that the user
      // sees a warning before the 109% trip. Real plants have alarms in this region.
      amber: 1.04,
      red: 1.07,
      // Approximate. The usual high setpoint of the power range neutron flux trip is 109% of rated.
      scram: 1.09,
    },
    {
      id: 'coolant-flow',
      readout: 'coolantFlow',
      direction: 'below',
      // Approximate, chosen for the display: amber at 95% and red at 90% of rated flow, so that the
      // user sees a warning before the trip at 87%. Red sits at the usual real trip level.
      amber: 0.95,
      red: 0.9,
      // Approximate. Real plants trip at about 90% of rated loop flow. This model trips at 87%, so that
      // a 10% cut on the slider shows its effect without a trip. With the pumps off, flow falls to 87%
      // in about 2 s.
      scram: 0.87,
    },
    {
      id: 'fuel-temperature',
      readout: 'fuelCentrelineTemperature',
      direction: 'above',
      // Approximate. These act on the core average centreline. The hottest pellets run about twice as
      // far above the coolant, and UO2 melts at about 3100 K.
      amber: 1250,
      red: 1400,
      scram: 1600,
    },
    {
      id: 'boiling-margin',
      readout: 'boilingMargin',
      direction: 'below',
      // Approximate. The outlet must stay well below boiling; the hottest channels run hotter still.
      amber: 12,
      red: 5,
      scram: 1,
    },
  ],
  // Approximate. About one year at full power before the simulation starts.
  operatingTimeS: 3.15e7,
  // Chosen for the display, not plant values: all faster than a real plant, so that the user can see
  // them work. Real rods move about 72 steps a
  // minute out of 228, a full stroke in about 3 minutes; here 50 s. Real boron changes take tens of
  // minutes; here 2 ppm/s. Real turbines change load at about 5% a minute; here 5% a second.
  inputRatesPerS: { rodWithdrawal: 0.02, boronPpm: 2, inletTemperatureK: 1, load: 0.05 },
  // These must match the control defaults in controls.ts.
  referenceInputs: {
    // Approximate. At full power the rods sit nearly all the way out, as in a real plant, where the
    // lead control bank is only a little inserted.
    rodWithdrawal: 0.88,
    // Approximate. Middle of a cycle.
    boronPpm: 800,
    // Rated flow and full load: the engine's reference point is at 1 for both.
    coolantFlow: 1,
    // Must equal the loop inlet above, 292 °C.
    inletTemperatureK: 565.15,
    load: 1,
  },
}

/**
 * Published typical values for a large four-loop PWR at full power, in engine units. Tests check the
 * engine's steady state against these, within 5%.
 */
export const typicalValues = {
  // Approximate. Four-loop plants are rated at about 3400 to 3600 MWt.
  thermalPowerW: 3400e6,
  // 556 °F, 291.1 °C [HRTD 1.2].
  coolantInletTemperatureK: 564.25,
  // 617 °F, 325 °C [HRTD 1.2].
  coolantOutletTemperatureK: 598.15,
  // Approximate: a core average centreline of about 1150 K (see `centrelineFactor`).
  fuelCentrelineTemperatureK: 1150,
  // Approximate. About 2250 psia (2235 psig), the usual normal operating pressure (see `pressurePa`).
  pressurePa: 15.5e6,
  // About 33%: 950 to 1250 MWe from plants of about 3400 MWt [NRC TTC].
  efficiency: 0.33,
} as const

/**
 * For each input, the range in engine units over which the reactor settles with no trip when that
 * input alone moves from the reference point. Step 2.5 sets the slider ranges from these. Measured
 * with the engine in `src/physics/pwrData.test.ts`, which also checks them.
 *
 * Rods are safe over their whole range: from the default, fully out adds about 40 pcm, and power
 * settles about 2% higher. Boron, the inlet and the load are narrow on the side that raises power: a
 * PWR at full power has only a few percent of room before the 109% trip.
 */
export const safeInputRanges = {
  rodWithdrawal: { min: 0, max: 1 },
  boronPpm: { min: 790, max: 1300 },
  coolantFlow: { min: 0.9, max: 1.1 },
  inletTemperatureK: { min: 563.15, max: 595.15 },
  load: { min: 0.2, max: 1.07 },
} as const satisfies Partial<Record<EngineInputId, { readonly min: number; readonly max: number }>>
