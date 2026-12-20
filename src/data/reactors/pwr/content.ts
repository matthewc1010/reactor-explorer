import type { ReactorContent } from '../../types'

/** PWR explainer, fact card and sources. Step 2.8 writes it section by section. */
export const content: ReactorContent = {
  components: [
    {
      id: 'vessel',
      label: 'Reactor vessel',
      description: 'A thick steel tank that holds the core and the water under high pressure.',
    },
    {
      id: 'core',
      label: 'Core',
      description: 'Rods of uranium fuel, where splitting atoms make heat.',
    },
    {
      id: 'control-rods',
      label: 'Control rods',
      description: 'Rods that soak up neutrons to slow down or stop the chain reaction.',
    },
    {
      id: 'pressurizer',
      label: 'Pressurizer',
      description: 'A tall tank of water and steam that keeps the pressure high.',
    },
    {
      id: 'coolant-pump',
      label: 'Coolant pump',
      description: 'A large pump that pushes the water back into the reactor.',
    },
    {
      id: 'steam-generator',
      label: 'Steam generator',
      description: 'Hot water from the reactor boils separate water into steam.',
    },
    {
      id: 'turbine',
      label: 'Turbine',
      description: 'Steam pushes on the blades and spins the shaft.',
    },
    {
      id: 'generator',
      label: 'Generator',
      description: 'The spinning shaft turns a magnet inside coils to make electricity.',
    },
    {
      id: 'condenser',
      label: 'Condenser',
      description: 'Cold water turns the used steam back into water.',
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
