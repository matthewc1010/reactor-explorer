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
    'A PWR keeps its cooling water under such high pressure that it does not boil, and passes the heat to a second loop of water that makes the steam.',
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
      sourceIds: ['wna-reactors', 'nrc-catawba', 'nrc-wtsm-rods', 'nrc-wtsm-rps'],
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
  keyIdeas: [
    {
      title: 'Why high pressure stops boiling',
      body: 'Water boils when bubbles of steam can form inside it. A bubble can only grow if the steam inside can push back against the pressure of the water around it. Raise the pressure, and the water must get hotter before bubbles can form. At normal air pressure water boils at 100 °C. At 15.5 MPa it does not boil until about 345 °C. The water leaves the core at about 325 °C, about 20 °C below that point, so it stays liquid. The price is a thick steel vessel and strong pipes that can hold this pressure.',
      sourceIds: ['nist-water', 'wna-reactors', 'iaea-aris-wcr'],
    },
    {
      title: 'Why water is the moderator',
      body: 'Neutrons from fission start out very fast, about 10,000 km per second. Uranium-235 splits most easily when it is hit by a slow neutron, one moving at only about 2.2 km per second, about 6 times the speed of sound in air. A moderator is a material that slows neutrons down. It works best when it is made of light atoms, because a neutron loses the most speed when it bumps into something about its own size, like one snooker ball hitting another. Water is full of hydrogen, the lightest atom. So the same water that cools the core also slows the neutrons. Water also soaks up some neutrons, so the fuel must be enriched to 3 to 5% uranium-235. Natural uranium has only 0.7%.',
      sourceIds: ['wna-physics', 'doe-handbook', 'wna-reactors', 'wna-enrichment'],
    },
    {
      title: 'Negative feedback: a built-in brake',
      body: 'Feedback is what happens to the chain reaction when the core warms up. In a PWR it is negative, which means it works against the change. When the water gets hotter it expands, so there are fewer hydrogen atoms in the core to slow neutrons, and fewer atoms split. When the fuel gets hotter, the uranium-238 in it soaks up more neutrons. This is called the Doppler effect. So if power rises, temperature rises, and the higher temperature pulls the power back down. If steam formed in the core, the loss of moderator would slow the chain reaction even more. This brake works by physics alone, with no operator or machine.',
      sourceIds: ['wna-physics', 'wna-safety', 'wna-reactors'],
    },
    {
      title: 'Boron for slow, steady control',
      body: 'The primary water has boric acid dissolved in it. Boron soaks up neutrons, so more boron means fewer fissions. Because it is mixed through all of the water, it acts on the whole core at once. Fresh fuel has more uranium-235 than the chain reaction needs, so at the start of a fuel cycle the boron is high. As the fuel is used up over many months, operators lower the boron, until at the end of the cycle there is almost none. They add boric acid to raise it, or clean water to dilute it. There is a limit: boron makes the cooling water feedback weaker, so designs keep it within bounds.',
      sourceIds: ['nrc-wtsm-intro', 'nrc-boron', 'nrc-concepts-pwr', 'wna-reactors'],
    },
    {
      title: 'Delayed neutrons make control possible',
      body: 'Almost all neutrons from fission appear at once. But about 0.66% of them, for uranium-235, come out later. The longest-lived group has a half-life of about 56 seconds, so some of these neutrons appear several minutes after the fission. These delayed neutrons slow down how fast the chain reaction can grow or shrink. That gives the control rods and the feedback time to act. Without them, a reactor could not be controlled.',
      sourceIds: ['wna-physics'],
    },
    {
      title: 'Two loops keep radioactivity in one place',
      body: 'The primary water flows through the core, so it carries some radioactive material. The steam generator tubes are a wall between it and the secondary loop. So the steam, the turbine and the condenser stay almost free of radioactivity. The whole primary loop sits inside the containment building, which is built to hold in radioactive material if a pipe breaks.',
      sourceIds: ['nrc-concepts-pwr', 'nrc-wtsm-intro'],
    },
  ],
  safetyFeatures: [
    {
      title: 'The physics pushes back',
      body: 'If the core heats up, the negative feedback described above cuts the number of fissions on its own. Hotter water slows fewer neutrons, and hotter fuel soaks up more of them. This does not depend on power, pumps or people.',
      sourceIds: ['wna-safety', 'wna-physics'],
    },
    {
      title: 'Rods that fall by gravity',
      body: 'The control rods are held up by electric coils. If a reading goes past a safety limit, such as pressure falling too low, the protection system cuts the power to the coils. The rods then fall into the core under their own weight and stop the chain reaction. A power cut has the same effect.',
      sourceIds: ['nrc-wtsm-rods', 'nrc-wtsm-rps', 'nrc-concepts-pwr'],
    },
    {
      title: 'Layers of barriers',
      body: 'Radioactive material has to get past several walls to escape. The fuel is a solid ceramic pellet. The pellets are sealed inside metal tubes. The tubes sit inside the steel reactor vessel. All of this is inside a containment building of reinforced concrete, with walls at least a metre thick and a steel lining on the inside. These barriers are one part of an approach called defence in depth, which also includes safety systems, constant monitoring and plans for action.',
      sourceIds: ['wna-safety', 'nrc-concepts-pwr'],
    },
    {
      title: 'Emergency core cooling',
      body: 'If a pipe breaks and the primary water escapes, emergency systems refill the vessel with cool water that has boron in it. Some tanks, called accumulators, are held at pressure by nitrogen gas. When the loop pressure falls low enough, the gas pushes their water in with no power at all. Pumps backed by diesel generators add more water from a large storage tank, and can later recycle water that has collected on the containment floor.',
      sourceIds: ['nrc-concepts-pwr', 'nrc-wtsm-intro'],
    },
    {
      title: 'Cooling after shutdown',
      body: 'Stopping the chain reaction does not stop all the heat. Radioactive fission products keep making decay heat: about 6 to 7% of full power just after shutdown, falling to about 1% after two hours. Backup pumps feed water to the steam generators, and the steam carries this heat away. Later, a separate cooling system takes over. Even with the main pumps off, warm water rising from the core keeps the loop flowing slowly, which is enough for decay heat.',
      sourceIds: ['wna-safety', 'wna-reactors', 'nrc-concepts-pwr', 'nrc-wtsm-rcs'],
    },
    {
      title: 'Passive safety in newer designs',
      body: 'Some newer designs lean on gravity and natural circulation instead of pumps. The AP1000, for example, needs no safety pumps to remove heat in an accident, and is meant to stay safe for about 72 hours with no action by the operators. Other new designs, such as the EPR, keep active safety systems with extra backups, and add a core catcher under the vessel to hold melted fuel.',
      sourceIds: ['wna-advanced', 'nrc-ap1000-fser'],
    },
  ],
  knownWeaknesses: [
    {
      title: 'A pipe break needs a fast response',
      body: 'The primary water is very hot and under very high pressure. If a large pipe breaks, it flashes to steam and escapes quickly. Emergency systems must then refill the core before the fuel overheats. In older plants, most of these systems need pumps, which need power from the grid or from diesel generators on site.',
      sourceIds: ['nrc-pwr', 'nrc-concepts-pwr', 'nrc-wtsm-intro'],
    },
    {
      title: 'Three Mile Island, 1979',
      body: 'At Three Mile Island Unit 2 in the USA, a PWR, the main feedwater pumps stopped. A relief valve on the pressurizer then stuck open, but the control room instruments showed it as closed. Coolant kept draining away, and the operators did not realise it. At least 45% of the core melted. The reactor vessel and the containment building held. The small release of radioactive gas had no detectable effect on the health of workers or the public. The accident led to big changes in operator training, instruments, emergency planning and safety rules.',
      sourceIds: ['nrc-tmi', 'wna-tmi'],
    },
    {
      title: 'Steam generator tubes wear out',
      body: 'The steam generator tubes are thin, so they can corrode, crack or leak. A leaking tube lets radioactive primary water into the secondary loop. Since 1980, more than 110 PWRs have had their steam generators replaced after 20 to 30 years of service.',
      sourceIds: ['wna-reactors', 'nrc-concepts-pwr', 'nrc-steam-generators'],
    },
    {
      title: 'Boric acid can eat steel',
      body: 'Boron control means the primary water contains boric acid, which can corrode ordinary steel where it leaks out. In 2002, workers at the Davis-Besse plant in the USA, a PWR, found a football-sized hole eaten into the top of the reactor vessel head. The NRC called it a near failure of one of the barriers that hold in radioactive material.',
      sourceIds: ['nrc-davis-besse', 'nrc-concepts-pwr'],
    },
  ],
  strengths: [
    'The most common type of power reactor in the world, with decades of operating experience.',
    'Negative feedback makes the power steady and limits itself if the core heats up.',
    'Ordinary water serves as both coolant and moderator, and it is cheap and well understood.',
    'Two separate loops keep almost all radioactivity out of the turbine and condenser.',
    'A compact core makes a lot of heat for its size.',
    'It can raise and lower its output to follow demand for electricity.',
  ],
  challenges: [
    'The high pressure needs a thick steel vessel and strong pipes, which are large and costly.',
    'The water cannot get much hotter than about 325 °C, so only about a third of the heat becomes electricity.',
    'It needs enriched uranium fuel.',
    'The core must be cooled for a long time after shutdown, and older designs need pumps and backup power to do it.',
    'It must shut down to refuel, usually every 12 to 24 months.',
    'Used fuel stays radioactive for a very long time and must be stored safely.',
    'Large plants take many years and a lot of money to build.',
  ],
  facts: {
    coolant: {
      text: 'Ordinary (light) water, kept liquid by high pressure',
      sourceIds: ['wna-reactors'],
    },
    moderator: {
      text: 'Ordinary (light) water, the same water that cools the core',
      sourceIds: ['wna-reactors'],
    },
    fuel: {
      text: 'Uranium oxide pellets in zirconium alloy tubes',
      sourceIds: ['wna-reactors', 'nrc-catawba'],
    },
    enrichment: {
      text: 'About 3 to 5% uranium-235',
      sourceIds: ['wna-enrichment', 'iaea-aris-wcr'],
    },
    spectrum: {
      text: 'Thermal (slowed-down neutrons)',
      value: 'thermal',
      sourceIds: ['wna-physics'],
    },
    outletTemperatureC: {
      text: 'About 325 °C',
      value: 325,
      sourceIds: ['wna-reactors', 'nrc-catawba'],
    },
    pressureMPa: {
      text: 'About 15.5 MPa, about 150 times normal air pressure',
      value: 15.5,
      sourceIds: ['iaea-aris-wcr', 'wna-reactors'],
    },
    efficiencyPercent: {
      // Net: EIA gives the US nuclear fleet's average heat rate as 10,443 Btu of heat per kWh of
      // electricity (2025). One kWh is 3,412 Btu, so net efficiency = 3,412 / 10,443 = 32.7%.
      // Gross: WNA gives 33 to 37% (gross MWe divided by MWt).
      text: 'About 33% net for the US fleet (about 33 to 37% gross)',
      value: 33,
      sourceIds: ['eia-heat-rate', 'wna-reactors'],
      approximate: true,
    },
    sizeMWe: {
      text: 'Most are about 900 to 1,400 MWe',
      value: 1000,
      sourceIds: ['pris-world'],
      approximate: true,
    },
    powerDensityMWPerM3: {
      text: 'About 100 MW per cubic metre of core',
      value: 100,
      sourceIds: ['inl-power-density', 'nrc-catawba'],
      approximate: true,
    },
    firstOperation: {
      text: '1957, at Shippingport in the USA, the first full-scale PWR power station. The design began in submarines such as USS Nautilus (1955).',
      sourceIds: [
        'asme-shippingport',
        'ans-shippingport',
        'pris-shippingport',
        'wna-reactors',
        'wna-ships',
      ],
    },
    examplePlants: {
      text: 'Sizewell B (UK, 1995), Barakah 1 (UAE, 2020), Vogtle 3 (USA, 2023) and Flamanville 3 (France, 2024)',
      sourceIds: ['pris-sizewell-b', 'pris-barakah-1', 'pris-vogtle-3', 'pris-flamanville-3'],
    },
    operatingToday: {
      text: '310, about 3 in every 4 of the 419 power reactors in operation',
      sourceIds: ['pris-world', 'wna-reactors'],
      asOf: '2026-12-20',
    },
  },
  experiments: [
    {
      title: 'Ask the turbine for less heat',
      steps: [
        'Watch Power level, Coolant inlet and Electrical output.',
        'Move Turbine heat demand from 100% down to 50%. Leave the control rods alone.',
        'Wait about two minutes for the readings to settle.',
      ],
      explanation:
        'The steam generator now takes less heat out of the primary water, so the water comes back to the core hotter. The coolant inlet rises from about 292 °C to about 304 °C. Hotter water slows fewer neutrons, so fewer atoms split and the power falls, even though nobody touched the rods. It settles at about 61%, not 50%. In this model the steam generator takes heat faster when the water is warmer, so heat made and heat taken meet a little above half. In a real PWR the turbine valves set how much steam flows, so the power would settle close to 50%. Electrical output falls from about 1,120 MWe to about 680 MWe.',
    },
    {
      title: 'Push the rods in and watch the core push back',
      steps: [
        'Watch Power level, Coolant outlet and Reactivity.',
        'Move Control rods withdrawn from 88% down to 80%.',
        'Watch for about a minute.',
      ],
      explanation:
        'The rods soak up more neutrons. Reactivity goes below zero and the power drops to about 88% in about 4 seconds. Then the power climbs back a little and settles at about 92%. The rods took away about 130 pcm. As the power fell, the fuel and the water cooled: the coolant outlet goes from about 325 °C to about 322 °C. Cooler fuel soaks up fewer neutrons in its uranium-238 (the Doppler effect), which gives back about 50 pcm. Cooler water slows more neutrons, which gives back about 80 pcm. Once these two cancel the rods, reactivity is back to zero and the power holds steady at its new, lower level. Now try the other way. Pulling the rods all the way out, to 100%, raises the power by only about 2%, because at full power they are already almost all the way out.',
    },
    {
      title: 'Stop the pumps',
      steps: [
        'Watch Core coolant flow, Power level, Margin to boiling, Decay heat and the Simulated time clock.',
        'Move Primary coolant flow down to 0%.',
        'After the reactor shuts down, set the simulation speed to 10x and watch for a few minutes. Then press Reset to normal operation.',
      ],
      explanation:
        'The pumps do not stop at once. Heavy flywheels keep them turning for about half a minute, so the flow falls gradually: about 72% of normal after 5 seconds, 51% after 10 and 19% after 25. About 2 seconds in, when the flow has fallen to 87% of normal, the reactor shuts itself down with an automatic SCRAM. The power drops to about 10% within 5 seconds, then falls much more slowly: about 4.5% after 30 seconds, about 3% after a minute and about 2.4% after two minutes. All of these times are simulated time, so at 10x read them from the Simulated time clock, not from your watch. The slow tail is mostly decay heat from the fission products: about 70% of the power reading at 30 seconds and over 90% at two minutes. This is why a reactor that is shut down still needs cooling. Once the pumps have stopped, warm water rising from the core keeps about 7% of the normal flow moving, and the margin to boiling stays above zero the whole time.',
    },
  ],
  sources: [
    {
      id: 'wna-reactors',
      title: 'Nuclear Power Reactors',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/nuclear-power-reactors/overview/nuclear-power-reactors',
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
    {
      id: 'wna-enrichment',
      title: 'Uranium Enrichment',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/nuclear-fuel-cycle/conversion-enrichment-and-fabrication/uranium-enrichment',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-boron',
      title: 'NUREG-0933, Issue 185: Control of Recriticality Following Small-Break LOCA in PWRs',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/sr0933/section-3-new-generic-issues/issue-185-control-recriticality-following-small-break-loca-pwrs',
      checked: '2026-12-20',
    },
    {
      id: 'wna-advanced',
      title: 'Advanced Nuclear Power Reactors',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/nuclear-power-reactors/other/advanced-nuclear-power-reactors',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-pwr',
      title: 'Pressurized Water Reactors',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/reactors/power/pwrs',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-tmi',
      title: 'Backgrounder on the Three Mile Island Accident',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/regulations-legislation/fact-sheets-brochures/backgrounder-on-the-three-mile-island-accident',
      checked: '2026-12-20',
    },
    {
      id: 'wna-tmi',
      title: 'Three Mile Island Accident',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/safety-and-security/safety-of-plants/three-mile-island-accident',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-davis-besse',
      title: 'Backgrounder on Improvements Resulting From Davis-Besse Incident',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/reading-rm/doc-collections/fact-sheets/davis-besse-improv',
      checked: '2026-12-20',
    },
    {
      id: 'wna-ships',
      title: 'Nuclear-Powered Ships',
      publisher: 'World Nuclear Association',
      url: 'https://world-nuclear.org/information-library/non-power-nuclear-applications/transport/nuclear-powered-ships',
      checked: '2026-12-20',
    },
    {
      id: 'inl-power-density',
      title:
        'Feasibility Study of Supercritical Light Water Cooled Fast Reactors for Actinide Burning and Electric Power Production (INEEL/EXT-02-01330, 2002)',
      publisher: 'Idaho National Engineering and Environmental Laboratory',
      url: 'https://inldigitallibrary.inl.gov/content/uploads/50/2026/04/2906929.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'pris-world',
      title: 'Power Reactor Information System (PRIS): world statistics and reactor lists',
      publisher: 'International Atomic Energy Agency',
      url: 'https://pris-stats.iaea.org/world-statistics',
      checked: '2026-12-20',
    },
    {
      id: 'pris-shippingport',
      title: 'PRIS reactor details: Shippingport',
      publisher: 'International Atomic Energy Agency',
      url: 'https://pris-stats.iaea.org/reactor/890',
      checked: '2026-12-20',
    },
    {
      id: 'pris-sizewell-b',
      title: 'PRIS reactor details: Sizewell B',
      publisher: 'International Atomic Energy Agency',
      url: 'https://pris-stats.iaea.org/reactor/263',
      checked: '2026-12-20',
    },
    {
      id: 'pris-barakah-1',
      title: 'PRIS reactor details: Barakah 1',
      publisher: 'International Atomic Energy Agency',
      url: 'https://pris-stats.iaea.org/reactor/1050',
      checked: '2026-12-20',
    },
    {
      id: 'pris-vogtle-3',
      title: 'PRIS reactor details: Vogtle 3',
      publisher: 'International Atomic Energy Agency',
      url: 'https://pris-stats.iaea.org/reactor/1042',
      checked: '2026-12-20',
    },
    {
      id: 'pris-flamanville-3',
      title: 'PRIS reactor details: Flamanville 3',
      publisher: 'International Atomic Energy Agency',
      url: 'https://pris-stats.iaea.org/reactor/873',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-wtsm-rps',
      title: 'Westinghouse Technology Systems Manual, Section 12.1: Reactor Protection System',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/docs/ML1122/ML11223A300.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'doe-handbook',
      title:
        'DOE Fundamentals Handbook: Nuclear Physics and Reactor Theory, Volume 1 (DOE-HDBK-1019/1-93)',
      publisher: 'US Department of Energy',
      url: 'https://www.energy.gov/sites/default/files/2026-04/DOE-HDBK-1019-93_VOL1.pdf',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-steam-generators',
      title: 'Backgrounder on Steam Generator Tube Issues',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/regulations-legislation/fact-sheets-brochures/backgrounder-on-steam-generator-tube-issues',
      checked: '2026-12-20',
    },
    {
      id: 'asme-shippingport',
      title: 'Landmark 47: Shippingport Nuclear Power Station',
      publisher: 'American Society of Mechanical Engineers',
      url: 'https://www.asme.org/about-asme/engineering-history/landmarks/47-shippingport-nuclear-power-station',
      checked: '2026-12-20',
    },
    {
      id: 'ans-shippingport',
      title: 'Shippingport Atomic Power Station: Five Fast Facts',
      publisher: 'American Nuclear Society',
      url: 'https://www.ans.org/news/article-2004/shippingport-atomic-power-station-/',
      checked: '2026-12-20',
    },
    {
      id: 'eia-heat-rate',
      title:
        'Electric Power Annual, Table 8.1: Average Operating Heat Rate for Selected Energy Sources',
      publisher: 'US Energy Information Administration',
      url: 'https://www.eia.gov/electricity/annual/html/epa_08_01.html',
      checked: '2026-12-20',
    },
    {
      id: 'nrc-ap1000-fser',
      title:
        'NUREG-1793, Final Safety Evaluation Report for the AP1000 Design, Chapter 22: Regulatory Treatment of Non-Safety Systems',
      publisher: 'US Nuclear Regulatory Commission',
      url: 'https://www.nrc.gov/reading-rm/doc-collections/nuregs/staff/sr1793/initial/chapter22.pdf',
      checked: '2026-12-20',
    },
  ],
}
