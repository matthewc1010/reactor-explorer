/**
 * The engine's fixed timestep, s.
 *
 * The kinetics would stay stable with a much longer step. The limit comes from holding reactivity
 * still during each step. In a SCRAM it moves by about 2000 pcm/s, and halving the step then changes
 * the power by 3.4% at 0.02 s, 1.4% at 0.01 s and 0.6% at 0.005 s. A short step also means that
 * Doppler feedback answers a prompt critical rise sooner.
 *
 * At 60x speed this is 12 000 steps each real second, or 200 in one frame at 60 frames per second.
 * A kinetics step takes 0.1 to 0.2 microseconds on a desktop computer.
 */
export const FIXED_STEP_S = 0.005
