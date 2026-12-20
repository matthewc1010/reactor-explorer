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
  inOneSentence:
    'A PWR keeps its cooling water under such high pressure that it cannot boil, and passes the heat to a second loop of water that makes the steam.',
  howItWorks: [
    {
      title: 'Fission heats the fuel',
      body: 'The fuel is small pellets of uranium oxide, stacked inside long, thin metal tubes called fuel rods. A large core holds about 50,000 of them. When a neutron hits a uranium-235 atom, the atom can split in two. This is fission. The two pieces fly apart very fast and heat the pellet as they slow down. Each split also frees 2 or 3 new neutrons, which can go on to split more atoms. This is the chain reaction.',
      componentId: 'core',
      sourceIds: ['wna-reactors', 'wna-physics', 'nrc-catawba'],
    },
    {
      title: 'Control rods set the pace',
      body: 'Control rods contain materials that soak up neutrons, such as boron carbide or an alloy of silver, indium and cadmium. They enter the core from above. Pull them out and more neutrons are free to cause fission, so the power rises. Push them in and the power falls. In an emergency shutdown, called a SCRAM, the power to the electric coils that grip the rods is cut, and the rods fall into the core under their own weight.',
      componentId: 'control-rods',
      sourceIds: ['wna-reactors', 'nrc-catawba', 'nrc-wtsm-rods'],
    },
    {
      title: 'Water carries the heat away',
      body: 'The core sits inside the reactor vessel, a steel tank with walls up to 30 cm thick. Water enters at about 290 °C. It flows down between the vessel wall and a steel barrel around the core, then turns and flows up through the fuel, where it picks up heat. It leaves at about 325 °C. This water is called the primary coolant, and the circuit it flows around is the primary loop.',
      componentId: 'vessel',
      sourceIds: ['wna-safety', 'nrc-concepts-pwr', 'nrc-catawba', 'wna-reactors'],
    },
    {
      title: 'High pressure stops the water boiling',
      body: 'At normal air pressure, water at 325 °C would boil at once. So the whole primary loop is kept at about 15.5 MPa, about 150 times normal air pressure. At that pressure water does not boil until about 345 °C, so it stays liquid. The pressurizer holds the pressure steady. It is a tall tank joined to the loop, with water in the bottom and steam at the top. Electric heaters boil a little more water to raise the pressure. A spray of cooler water turns some steam back into water to lower it.',
      componentId: 'pressurizer',
      sourceIds: ['wna-reactors', 'iaea-aris-wcr', 'nist-water', 'nrc-concepts-pwr'],
    },
    {
      title: 'Heat crosses into a second loop',
      body: 'The hot primary water flows through thousands of thin, U-shaped tubes inside the steam generator. One common design has about 3,400 of them. Water from a second, separate loop flows around the outside of the tubes. It is at a lower pressure, about 6 MPa, so it boils at about 280 °C and turns into steam. The tube walls keep the two loops apart, so the steam carries little or no radioactive material.',
      componentId: 'steam-generator',
      sourceIds: ['nrc-wtsm-intro', 'nrc-wtsm-rcs', 'nrc-concepts-pwr'],
    },
    {
      title: 'Pumps send the water back',
      body: 'The cooled primary water leaves the steam generator and goes to a reactor coolant pump, which pushes it back into the vessel. Each pump moves about 5 to 6 cubic metres of water every second. A large PWR has two to four of these loops, each with its own steam generator and pump. Without the pumps, warm water would still rise and cool water sink, so it would flow slowly on its own. That natural flow can cool a reactor that is shut down, but not one at full power.',
      componentId: 'coolant-pump',
      sourceIds: ['nrc-concepts-pwr', 'nrc-wtsm-rcs', 'wna-reactors'],
    },
    {
      title: 'Steam spins the turbine',
      body: 'Steam flows out of the containment building to the turbine hall. It pushes on rows of blades, first in a high pressure turbine and then in larger low pressure turbines. All of the turbines turn one long shaft.',
      componentId: 'turbine',
      sourceIds: ['nrc-wtsm-intro', 'nrc-concepts-pwr'],
    },
    {
      title: 'The generator makes electricity',
      body: 'The shaft turns the generator, which makes electricity for the grid. Only about a third of the heat from the core ends up as electricity. Most of the rest leaves through the condenser.',
      componentId: 'generator',
      sourceIds: ['nrc-wtsm-intro', 'wna-reactors'],
    },
    {
      title: 'The condenser closes the loop',
      body: 'Steam leaving the turbine goes to the condenser. Cold water from the sea, a river or a cooling tower flows through tubes and turns the steam back into water. The condenser works below air pressure, which lets the turbine take more energy from the steam. Pumps then send the water back to the steam generator to boil again. Roughly two thirds of the heat from the core leaves the plant here, in warm water.',
      componentId: 'condenser',
      sourceIds: ['nrc-concepts-pwr', 'nrc-wtsm-intro', 'wna-reactors'],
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
  sources: [
    {
      id: 'wna-reactors',
      title: 'Nuclear Power Reactors',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/nuclear-fuel-cycle/nuclear-power-reactors/nuclear-power-reactors',
      checked: '2026-12-20',
    },
    {
      id: 'wna-physics',
      title: 'Physics of Nuclear Energy',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/nuclear-fuel-cycle/introduction/physics-of-nuclear-energy',
      checked: '2026-12-20',
    },
    {
      id: 'wna-safety',
      title: 'Safety of Nuclear Power Reactors',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/safety-and-security/safety-of-plants/safety-of-nuclear-power-reactors',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-concepts-pwr',
      title: 'Reactor Concepts Manual: Pressurized Water Reactor Systems',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/reading-rm/basic-ref/students/for-educators/04.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-wtsm-intro',
      title:
        'Westinghouse Technology Systems Manual, Section 1.2: Introduction to Pressurized Water Reactor Generating Systems',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/docs/ML1122/ML11223A195.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-wtsm-rcs',
      title: 'Westinghouse Technology Systems Manual, Section 3.2: Reactor Coolant System',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/docs/ML1122/ML11223A213.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-wtsm-rods',
      title: 'Westinghouse Technology Systems Manual, Section 8.1: Rod Control System',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/docs/ML1122/ML11223A252.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-catawba',
      title:
        'Catawba Nuclear Station Updated Final Safety Analysis Report, Chapter 4, Appendix 4A: Tables',
      publisher: 'Duke Energy, published by the US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/docs/ML2010/ML20106E910.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'iaea-aris-wcr',
      title:
        'Advanced Large Water Cooled Reactors: a supplement to the Advanced Reactor Information System (2015)',
      publisher: 'International Atomic Energy Agency',
      url: 'https://aris.iaea.org/Publications/IAEA_WRC_Booklet.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'nist-water',
      title: 'NIST Chemistry WebBook: boiling point of water at 15.5 MPa',
      publisher: 'US National Institute of Standards and Technology',
      url: 'https://webbook.nist.gov/cgi/fluid.cgi?Action=Load&ID=C7732185&Type=SatT&Digits=5&PLow=15.5&PHigh=15.5&PInc=1&RefState=DEF&TUnit=C&PUnit=MPa&DUnit=kg%2Fm3&HUnit=kJ%2Fkg&WUnit=m%2Fs&VisUnit=uPa*s&STUnit=N%2Fm',
      checked: '2026-12-20',
    },
  ],
}
