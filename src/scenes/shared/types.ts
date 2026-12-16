/**
 * A live value. Parts call it once per frame inside `useFrame`, so it must be cheap and must not
 * create objects.
 */
export type Getter = () => number

/** A place on a plan view, in metres: x and z. */
export type Site = readonly [x: number, z: number]
