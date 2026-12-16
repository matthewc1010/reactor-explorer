import type { ReactorContent } from '../../types'

/** STUB for Phase 1. Every number is approximate. Step 2.8 writes the real text with sources. */
export const content: ReactorContent = {
  components: [
    { id: 'core', label: 'Core', description: 'Fission in the fuel makes heat here.' },
    {
      id: 'steam-generator',
      label: 'Steam generator',
      description: 'Hot primary water boils separate water here to make steam.',
    },
    {
      id: 'turbine',
      label: 'Turbine',
      description: 'Steam pushes the blades and turns the shaft.',
    },
  ],
  inOneSentence: 'High pressure keeps the water liquid, and a second loop makes the steam.',
  howItWorks: [
    {
      title: 'Fission heats the fuel',
      body: 'Atoms split in the fuel and release heat.',
      componentId: 'core',
    },
    {
      title: 'Hot water makes steam',
      body: 'The primary water passes its heat to a second loop, where water boils.',
      componentId: 'steam-generator',
    },
    {
      title: 'Steam turns the turbine',
      body: 'The turbine drives a generator that makes electricity.',
      componentId: 'turbine',
    },
  ],
  keyIdeas: [],
  safetyFeatures: [],
  knownWeaknesses: [],
  strengths: [],
  challenges: [],
  facts: {
    coolant: { text: 'Light water', approximate: true },
    moderator: { text: 'Light water', approximate: true },
    fuel: { text: 'Uranium dioxide', approximate: true },
    enrichment: { text: 'About 3 to 5% U-235', approximate: true },
    spectrum: { text: 'Thermal', value: 'thermal', approximate: true },
    outletTemperatureC: { text: 'About 326 °C', value: 326, approximate: true },
    pressureMPa: { text: 'About 15.5 MPa', value: 15.5, approximate: true },
    efficiencyPercent: { text: 'About 33%', value: 33, approximate: true },
    sizeMWe: { text: 'About 1,140 MWe', value: 1140, approximate: true },
    powerDensityMWPerM3: { text: 'About 100 MW per cubic metre', value: 100, approximate: true },
    firstOperation: { text: '1950s', approximate: true },
    examplePlants: { text: 'To be written in step 2.8', approximate: true },
  },
  experiments: [],
  sources: [],
}
