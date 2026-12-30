(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { mulberry32 } = node ? require('./sim.js') : root.PS;
  const NOW = 2026, MA = -1e6, STARS = 1169;

  const ERA = [
    { id: 'fossil', name: 'Fossil', icon: 'ammonite', best: [0, 2, 4], first: 'trex', from: 'the Fossil era' },
    { id: 'stone', name: 'Stone Age', icon: 'axe', best: [0, 3, 4], first: 'hippo', from: 'the Stone Age' },
    { id: 'bronze', name: 'Bronze Age', icon: 'wheel', best: [0, 1, 3], first: 'mammoth', from: 'the Bronze Age' },
    { id: 'renaissance', name: 'Renaissance', icon: 'vitruvian', best: [1, 2, 3], first: 'chinampa', from: 'the Renaissance' },
    { id: 'industrial', name: 'Industrial', icon: 'factory', best: [1, 3, 4], first: 'flyer', from: 'the Industrial era' },
    { id: 'atomic', name: 'Atomic and Space Age', tag: 'Space Age', icon: 'radiation', best: [1, 3, 4], first: 'mirror', from: 'the Space Age' },
    { id: 'future', name: 'Far Future', icon: 'hourglass', best: [0, 1, 4], first: 'footprint', from: 'the Far Future' },
    { id: 'end', name: 'End of Time', icon: 'loop', best: [0, 2, 4], first: 'evaporate', from: 'the End of Time' },
  ];

  const PLACES = [
    [
      { id: 'hell', y: 66 * MA, name: 'Hell Creek, Montana', short: 'Montana' },
      { id: 'cerrejon', y: 58 * MA, name: 'Cerrejón, Colombia', short: 'Colombia' },
      { id: 'whales', y: 37 * MA, name: 'Whale Valley, Egypt', short: 'Egypt' },
      { id: 'nebraska', y: 12 * MA, name: 'Nebraska, USA', short: 'Nebraska' },
      { id: 'ellesmere', y: 3.5 * MA, name: 'Ellesmere Island, Arctic Canada', short: 'Arctic Canada' },
    ], [
      { id: 'australia', y: -48000, name: 'Inland Australia', short: 'Australia' },
      { id: 'jura', y: -39000, name: 'Swabian Jura, Germany', short: 'Germany' },
      { id: 'sands', y: -21000, name: 'White Sands, New Mexico', short: 'New Mexico' },
      { id: 'gobekli', y: -9500, name: 'Göbekli Tepe, Turkey', short: 'Turkey' },
      { id: 'sahara', y: -6500, name: 'The green Sahara, Niger', short: 'Niger' },
    ], [
      { id: 'uruk', y: -3200, name: 'Uruk, Iraq', short: 'Iraq' },
      { id: 'giza', y: -2570, name: 'Giza, Egypt', short: 'Egypt' },
      { id: 'mohenjo', y: -2200, name: 'Mohenjo-daro, Pakistan', short: 'Pakistan' },
      { id: 'knossos', y: -1600, name: 'Knossos, Crete', short: 'Crete' },
      { id: 'anyang', y: -1200, name: 'Anyang, China', short: 'China' },
    ], [
      { id: 'ming', y: 1414, name: 'Ming China', short: 'China' },
      { id: 'florence', y: 1490, name: 'Florence, Italy', short: 'Italy' },
      { id: 'tenochtitlan', y: 1510, name: 'Tenochtitlan, Mexico', short: 'Mexico' },
      { id: 'istanbul', y: 1577, name: 'Istanbul, Turkey', short: 'Turkey' },
      { id: 'padua', y: 1610, name: 'Padua, Italy', short: 'Italy' },
    ], [
      { id: 'manchester', y: 1830, name: 'Manchester, England', short: 'England' },
      { id: 'london', y: 1854, name: 'London, England', short: 'London' },
      { id: 'ginza', y: 1882, name: 'Tokyo, Japan', short: 'Japan' },
      { id: 'chicago', y: 1893, name: 'Chicago, USA', short: 'Chicago' },
      { id: 'kitty', y: 1903, name: 'Kitty Hawk, USA', short: 'Kitty Hawk' },
    ], [
      { id: 'calder', y: 1956, name: 'Calder Hall, England', short: 'England' },
      { id: 'baikonur', y: 1957, name: 'Baikonur, Kazakhstan', short: 'Kazakhstan' },
      { id: 'florida', y: 1969, name: 'Florida, USA', short: 'Florida' },
      { id: 'tokyo', y: 1986, name: 'Tokyo, Japan', short: 'Japan' },
      { id: 'atacama', y: 2026, name: 'Atacama Desert, Chile', short: 'Chile' },
    ], [
      { id: 'niagara', on: 12000, name: 'Niagara River', short: 'North America' },
      { id: 'island', on: 1.3e6, name: 'A new island near Hawaii', short: 'the Pacific' },
      { id: 'california', on: 15e6, name: 'The coast of California', short: 'California' },
      { id: 'oneland', on: 250e6, name: 'One land again', short: 'one dry land' },
      { id: 'coast', on: 600e6, name: 'A bare coast', short: 'a bare coast' },
    ], [
      { id: 'giantsun', on: 7.6e9, name: 'Under the giant Sun', short: 'our solar system' },
      { id: 'frozen', on: 1e11, name: 'A planet with no star', short: 'our galaxy' },
      { id: 'laststars', on: 3e12, name: 'One of the last stars', short: 'our galaxy' },
      { id: 'dark', on: 1e15, name: 'The dark galaxy', short: 'our galaxy' },
      { id: 'nothing', on: 1e100, name: 'Nothing but you', short: 'empty space' },
    ],
  ];

  const FINDS = [
    [
      { id: 'trex', at: 0, name: 'T. rex', where: 'Montana, North America', dates: [-68e6, -66e6], label: 'FACT', fact: 'T. rex lived closer in time to you than to Stegosaurus, which died out almost 80 million years earlier.', src: 'Natural History Museum, London, and two studies in PLOS ONE' },
      { id: 'titanoboa', at: 1, name: 'Titanoboa', where: 'Cerrejón, Colombia', dates: [-60e6, -58e6], label: 'FACT', fact: 'This snake was about 13 metres long, longer than a city bus. It lived in early rainforests in Colombia.', src: 'a study in Nature and the Florida Museum. Published lengths run from 11 to 15 metres' },
      { id: 'penguin', at: 1, else: 'New Zealand', name: 'Giant penguin', where: 'Moeraki, New Zealand', dates: [-59.5e6, -55.5e6], label: 'FACT', fact: 'New Zealand once had a giant penguin. It may have weighed 150 kilograms, as much as three emperor penguins.', src: 'studies in Journal of Paleontology and Nature Communications' },
      { id: 'basilosaurus', at: 2, name: 'Whale with legs', where: 'Wadi Al-Hitan, Egypt', dates: [-38e6, -36.5e6], label: 'FACT', fact: 'This early whale still had two tiny back legs, with knees and toes. Its skeletons now lie in Egypt\'s desert.', src: 'a study in Science, and the IUCN' },
      { id: 'teleoceras', at: 3, name: 'Nebraska rhino', where: 'Ashfall, Nebraska', dates: [-12e6, -11.7e6], label: 'FACT', fact: 'Rhinos once lived in Nebraska, USA. Grass seeds are still stuck between the teeth of some fossils.', src: 'University of Nebraska State Museum and a study in Science' },
      { id: 'camel', at: 4, name: 'Arctic camel', where: 'Ellesmere Island, Arctic Canada', dates: [-4e6, -3e6], label: 'FACT', fact: 'Camels first came from North America. Giant ones lived in an Arctic forest where winter night lasts months.', src: 'studies in Nature Communications and Journal of Proteomics' },
    ], [
      { id: 'diprotodon', at: 0, name: 'Diprotodon', where: 'Inland Australia', dates: [-1e6, -38000], label: 'FACT', fact: 'Diprotodon was a wombat relative as heavy as a rhino, and carried its babies in a pouch.', src: 'Queensland Museum and the Australian Museum' },
      { id: 'flute', at: 1, name: 'Ice Age flute', where: 'Caves of the Swabian Jura, Germany', dates: [-40000, -33000], label: 'FACT', fact: 'The oldest flutes most experts accept, over 35,000 years old, were made of bird bone and mammoth tusk.', src: 'a study in Nature and the Smithsonian' },
      { id: 'sloth', at: 2, name: 'Giant ground sloth', where: 'White Sands, New Mexico', dates: [-21500, -10900], label: 'FACT', fact: 'At White Sands, people stepped right inside a giant sloth\'s footprints as they followed it.', src: 'US National Park Service and a study in Science Advances' },
      { id: 'pillar', at: 3, name: 'Carved pillar', where: 'Göbekli Tepe, Turkey', dates: [-9500, -8000], label: 'FACT', fact: 'These carved pillars, up to 5.5 metres tall, are over 5,000 years older than Stonehenge\'s stone circle.', src: 'German Archaeological Institute and English Heritage' },
      { id: 'hippo', at: 4, name: 'Hippo in the Sahara', where: 'Gobero, Niger', dates: [-7700, -2500], label: 'FACT', fact: 'Hippos and crocodiles once lived in the Sahara, back when it was green and full of lakes.', src: 'studies in PLOS ONE and PNAS' },
      { id: 'roofdoor', at: 4, else: 'Turkey', name: 'House with a roof door', where: 'Çatalhöyük, Turkey', dates: [-7100, -5950], label: 'FACT', fact: 'At Çatalhöyük there were no streets: people walked across the roofs and climbed down ladders into their homes.', src: 'the Çatalhöyük Research Project and a study in PNAS' },
    ], [
      { id: 'beads', at: 0, else: 'Egypt', name: 'Beads from space', where: 'Gerzeh, Egypt', dates: [-3300, -3000], label: 'FACT', fact: 'Egypt\'s first known iron came from space: beads hammered from a meteorite over 5,000 years ago.', src: 'studies in Meteoritics and Planetary Science' },
      { id: 'boat', at: 1, name: 'Stone boat', where: 'Giza, Egypt', dates: [-2589, -2566], label: 'FACT', fact: 'Boats carried stone close to the Great Pyramid along a branch of the Nile that no longer exists.', src: 'a study in PNAS and the Egyptian Ministry of Tourism and Antiquities' },
      { id: 'mammoth', at: 1, else: 'Arctic island', name: 'Woolly mammoth', where: 'Wrangel Island, Arctic Russia', dates: [-8000, -2000], label: 'FACT', fact: 'Woolly mammoths still lived on an Arctic island when the Great Pyramid was built.', src: 'studies in Cell and Nature' },
      { id: 'drain', at: 2, name: 'Brick drain', where: 'Mohenjo-daro, Pakistan', dates: [-2600, -1900], label: 'FACT', fact: 'Houses in Mohenjo-daro, Pakistan, had washing areas and brick drains more than 4,000 years ago.', src: 'Penn Museum and a study in Water Research' },
      { id: 'ball', at: 3, else: 'Mexico', name: 'Rubber ball', where: 'El Manatí, Mexico', dates: [-1600, 1500], label: 'FACT', fact: 'People in Mexico made rubber balls 3,600 years ago by mixing tree sap with juice from a vine.', src: 'MIT and studies in Science and Science Advances' },
      { id: 'bone', at: 4, name: 'Oracle bone', where: 'Anyang, China', dates: [-1254, -1041], label: 'FACT', fact: 'Kings in ancient China asked questions about the future, and scribes wrote them on ox bones and turtle shells.', src: 'a study in Radiocarbon and Columbia University' },
    ], [
      { id: 'giraffe', at: 0, name: 'Giraffe', where: 'Ming China, sent from Bengal', dates: [1414, 1438], label: 'FACT', fact: 'In 1414 a giraffe arrived in China as a gift from Bengal. Officials called it a qilin, a magical animal.', src: 'the official Ming records and Cambridge University' },
      { id: 'screw', at: 1, name: 'Leonardo\'s flying screw', where: 'Drawn in Milan, Italy', dates: [1487, 1519], label: 'FACT', fact: 'In the late 1480s Leonardo drew a flying machine shaped like a giant screw. It never became a working aircraft.', src: 'Max Planck Institute for the History of Science and Linda Hall Library' },
      { id: 'chinampa', at: 2, name: 'Floating garden', where: 'Tenochtitlan, Mexico', dates: [1300, 1521], label: 'FACT', fact: 'The Aztec floating gardens did not float. Farmers built them from mud, plants and willow trees in shallow lakes.', src: 'NASA Earth Observatory and the FAO' },
      { id: 'bridge', at: 2, else: 'Peru', name: 'Grass rope bridge', where: 'Apurímac River, Peru', dates: [1400, 1700], label: 'FACT', fact: 'Inca rope bridges were made of grass. People in Peru still rebuild one every year, in about three days.', src: 'UNESCO and the Smithsonian' },
      { id: 'tulip', at: 3, name: 'Tulip', where: 'Istanbul, Turkey', dates: [1500, 1700], label: 'FACT', fact: 'Tulips are not Dutch by birth. In the 1500s, garden tulips came to Europe from Ottoman lands.', src: 'the British Library and a study in Scientific Reports' },
      { id: 'telescope', at: 4, name: 'Telescope', where: 'The Netherlands, then Padua', dates: [1608, 1700], label: 'FACT', fact: 'Telescopes grew out of reading glasses. The first known patent request, in 1608, came from an eyeglass maker.', src: 'Rice University and Linda Hall Library' },
    ], [
      { id: 'railway', at: 0, name: 'Floating railway', where: 'Chat Moss, near Manchester', dates: [1830, 1914], label: 'FACT', fact: 'A deep bog swallowed the tracks, so in the 1820s engineers floated the railway across it on tree trunks.', src: 'Science and Industry Museum, Manchester, and Linda Hall Library' },
      { id: 'quagga', at: 0, else: 'South Africa', name: 'Quagga', where: 'Southern Africa', dates: [1760, 1883], label: 'FACT', fact: 'This zebra had stripes mostly in front. In 1984 it became the first extinct animal to have some DNA read.', src: 'studies in Nature and Biology Letters' },
      { id: 'iguanodon', at: 1, name: 'Iguanodon statue', where: 'Crystal Palace, London', dates: [1854, 1914], label: 'FACT', fact: 'The first life-size dinosaur models opened in 1854. The horn on Iguanodon\'s nose was really a spike from its thumb.', src: 'Natural History Museum, London, and the University of Cambridge' },
      { id: 'jonathan', at: 2, else: 'St Helena', name: 'Jonathan the tortoise', where: 'St Helena, South Atlantic', dates: [1882, 2026], label: 'FACT', fact: 'Jonathan the tortoise came to St Helena in 1882, already fully grown. He was still alive in 2026.', src: 'University of Cambridge and Guinness World Records' },
      { id: 'ferris', at: 3, name: 'First Ferris wheel', where: 'Chicago, USA', dates: [1893, 1906], label: 'FACT', fact: 'The first Ferris wheel had 36 cabins, and each one had room for at least 40 people.', src: 'Chicago Historical Society and the Field Museum' },
      { id: 'flyer', at: 4, name: 'Wright Flyer', where: 'Kill Devil Hills, near Kitty Hawk', dates: [1903, 1903], label: 'FACT', fact: 'The first controlled, powered aeroplane flight, in 1903, lasted 12 seconds. It was shorter than many airliners are long.', src: 'Smithsonian and the US National Park Service' },
    ], [
      { id: 'coelacanth', at: 0, else: 'Indian Ocean', name: 'Coelacanth', where: 'Deep sea off South Africa', dates: [1938, 2026], label: 'FACT', fact: 'Scientists thought coelacanths died out with the dinosaurs, until a fishing crew caught one in 1938.', src: 'NOAA Fisheries and the Australian Museum' },
      { id: 'sputnik', at: 1, name: 'Sputnik', where: 'Launched from Baikonur', dates: [1957, 1958], label: 'FACT', fact: 'Most people who watched Sputnik cross the sky in 1957 were really seeing part of its huge rocket.', src: 'NASA and the Smithsonian' },
      { id: 'mirror', at: 2, else: 'the Moon', name: 'Moon mirror', where: 'Sea of Tranquility, the Moon', dates: [1969, 2026], label: 'FACT', fact: 'Mirrors left on the Moon in 1969 still bounce laser light back to scientists on Earth.', src: 'NASA JPL and the University of California San Diego' },
      { id: 'tubeworm', at: 3, else: 'deep sea', name: 'Giant tube worms', where: 'Hot springs on the Pacific sea floor', dates: [1977, 2026], label: 'FACT', fact: 'Giant tube worms at deep sea hot springs have no mouth. Bacteria living inside them make their food.', src: 'Woods Hole Oceanographic Institution and the 1981 species description' },
      { id: 'kakapo', at: 4, else: 'New Zealand', name: 'Kākāpō', where: 'Islands of southern New Zealand', dates: [1945, 2026], label: 'FACT', fact: 'In 1995 only 51 kākāpō, the world\'s heaviest parrots, were left. By 2026 there were about 325.', src: 'New Zealand Department of Conservation and New Zealand Birds Online' },
      { id: 'record', at: 4, else: 'deep space', name: 'Voyager\'s golden record', where: 'Beyond the planets', dates: [1977, 2026], label: 'FACT', fact: 'Voyager 1 carries a gold record with greetings in 55 languages. No human-made object is farther from Earth.', src: 'NASA and The Planetary Society' },
    ], [
      { id: 'falls', at: 0, name: 'Niagara Falls', where: 'Canada and the United States', on: [-12500, 30000], label: 'FACT', fact: 'Niagara Falls has crept about 11 kilometres upstream since the last ice age, and it is still moving.', src: 'International Joint Commission and Niagara Falls State Park' },
      { id: 'footprint', at: 0, else: 'the Moon', name: 'Moon footprints', where: 'The Moon', on: [-57, 80000], label: 'FORECAST', fact: 'Astronaut footprints on the Moon will not last forever. Small impacts should erase them in tens of thousands of years.', src: 'NASA and Arizona State University, one study' },
      { id: 'lageos', at: 1, else: 'in orbit', name: 'LAGEOS satellite', where: 'About 5,900 km above the Earth', on: [-50, 8e6], label: 'FORECAST', fact: 'A satellite called LAGEOS carries a map for the future: where Earth\'s continents may be in 8 million years.', src: 'NASA and Linda Hall Library' },
      { id: 'gliese', at: 1, name: 'A star comes close', where: 'Gliese 710, passing our Sun', on: [1.2e6, 1.4e6], label: 'FORECAST', fact: 'In 1.3 million years a star, Gliese 710, should pass about 20 times closer than today\'s nearest night star.', src: 'two studies in Astronomy and Astrophysics' },
      { id: 'sliding', at: 2, name: 'Sliding California', where: 'San Andreas Fault, California', on: [0, 20e6], label: 'FORECAST', fact: 'The ground under Los Angeles is sliding towards San Francisco. They could be neighbours in 15 to 20 million years.', src: 'US Geological Survey and the Geological Society of London' },
      { id: 'lasteclipse', at: 4, name: 'Last total eclipses', where: 'Seen from the Earth', on: [0, 600e6], label: 'FORECAST', fact: 'The Moon is slowly drifting away, so total solar eclipses should end in roughly 600 million years.', src: 'NASA and the Smithsonian' },
    ], [
      { id: 'swelling', at: 0, name: 'The giant Sun', where: 'Our solar system', on: [5.4e9, 7.72e9], label: 'FORECAST', fact: 'The dying Sun will swell up and swallow Mercury and Venus. Scientists still argue about what happens to Earth.', src: 'NASA and KU Leuven' },
      { id: 'wanderer', at: 1, name: 'Wandering planet', where: 'All over our galaxy', on: [0, 1e34], label: 'FORECAST', fact: 'Our galaxy probably holds trillions of planets with no star. One day, the Sun\'s giant planets may join them.', src: 'NASA and a study in the Astronomical Journal' },
      { id: 'proxima', at: 2, name: 'Proxima Centauri', where: 'The star nearest the Sun today', on: [0, 4e12], label: 'FORECAST', fact: 'Proxima, the nearest star to the Sun, should keep shining for about four trillion years, long after the Sun dies.', src: 'ESA and a study in the Astrophysical Journal' },
      { id: 'crystal', at: 3, name: 'Crystal star', where: 'All over our galaxy', on: [0, 1e34], label: 'FORECAST', fact: 'After the Sun dies, its Earth-sized core will slowly freeze into a solid crystal ball.', src: 'ESA and the University of Warwick' },
      { id: 'second', at: 3, name: 'Second-chance star', where: 'Our galaxy', on: [0, 1e19], label: 'FORECAST', fact: 'When normal stars are gone, two failed stars can still join together and light up as a new one.', src: 'University of Michigan and Caltech' },
      { id: 'evaporate', at: 4, name: 'The last black hole', where: 'Empty space', on: [0, 1.01e100], label: 'THEORY', fact: 'The biggest black holes could last about a googol years. That is a 1 followed by 100 zeros.', src: 'Illinois State University and the University of Michigan' },
    ],
  ];

  const CROSS = [
    { id: 'dust', name: 'Star dust', icon: 'dust', tell: 'Dust from exploded stars. The stream takes you up and down', label: 'FACT', fact: 'Dust from exploded stars lies on the ocean floor. Much of it fell two to three million years ago.', src: 'Australian National University and a study in the Astrophysical Journal', scale: 'Real star dust is far too thin to see. We gave it a glow and a push.' },
    { id: 'hole', name: 'Black hole', icon: 'hole', tell: 'Its pull bends your path. Steer against it', label: 'FACT', fact: 'Time runs slower near a black hole. Go close, come home, and everyone else has aged more than you.', src: 'MIT and the GRAVITY Collaboration', scale: 'Sizes are squeezed to fit. A real flyby gains minutes, not centuries, so it does not explain the years you skip.' },
    { id: 'pulsar', name: 'Pulsar', icon: 'pulsar', tell: 'A spinning dead star. Each beat shows shards and nudges you', label: 'FACT', fact: 'Jocelyn Bell found the first pulsar in 1967. As a joke she marked it LGM, for Little Green Men.', src: 'University of Cambridge and CSIRO', scale: 'The first one found pulsed every 1.33 seconds. Ours is a little faster. You would need a radio telescope to notice. The nudge is ours.' },
    { id: 'rings', name: 'Saturn\'s rings', icon: 'rings', tell: 'You are in a gap. It rises and falls, and its edges carry you', label: 'FACT', fact: 'Saturn\'s tiny moon Daphnis raises waves about a kilometre high in rings only about ten metres thick.', src: 'NASA and a study in the Astronomical Journal', scale: 'Real ring waves are far longer than these.' },
    { id: 'eclipse', name: 'The eclipse of 1919', icon: 'eclipse', tell: 'The Sun bends light, so the shards shift as you come near', label: 'FACT', fact: 'In 1919 an eclipse seen from Brazil and an African island showed that the Sun bends starlight.', src: 'Max Planck Society and a history study from Brazil', scale: 'The real shift is about a thousand times smaller than the Sun looks. We stretched it. The rings show where the stars really are.' },
    { id: 'sling', name: 'Slingshot at Jupiter', icon: 'sling', tell: 'Pass behind the planet to leave faster, in front to leave slower', label: 'FACT', fact: 'Pioneer 10 more than doubled its speed by flying behind Jupiter. Jupiter slowed down by almost nothing.', src: 'NASA and the American Journal of Physics', scale: 'A real flyby takes days.' },
    { id: 'dark', name: 'The lights go out', icon: 'dark', tell: 'Big bright stars burn out first. Small ones last far longer', label: 'FORECAST', fact: 'The last ordinary stars should fade about 100 trillion years from now. The universe is nearly 14 billion years old.', src: 'University of Michigan and NASA', scale: 'New stars will still be born for a long time. We only show the old ones leaving. The push is ours.' },
  ];
  const WORMHOLE = { id: 'worm', name: 'Wormhole', icon: 'worm', label: 'THEORY', text: 'The maths allows a tunnel like this. Nobody has ever found one', tell: 'THEORY: nobody has found one. Ours leads back to the start', fact: 'A wormhole would look like a ball with another sky inside. Nobody has ever found one.', src: 'NASA and the American Journal of Physics', scale: 'The maths says it would snap shut before you got through. We hold it open for the story.' };
  CROSS.push(WORMHOLE);
  const LABELS = [['FACT', 'We have the evidence.'], ['THEORY', 'The maths works, nobody has seen it.'], ['FORECAST', 'What scientists expect.']];

  const ALL = FINDS.flatMap((list, era) => list.map((f) => Object.assign(f, { era, place: PLACES[era][f.at] })));
  const FIND = Object.fromEntries(ALL.map((f) => [f.id, f]));
  const SPOT = Object.fromEntries(PLACES.flatMap((list, era) => list.map((p, i) => [p.id, Object.assign(p, { era, i })])));

  const spell = (n) => (n >= 100 ? String(Math.round(n)) : String(+n.toPrecision(2)));
  function ahead(log) {
    if (log < 6) { const step = log < 3 ? 1 : log < 4 ? 10 : 100; return `In ${Math.max(1, Math.round(10 ** log / step) * step).toLocaleString('en')} years`; }
    const names = ['million', 'billion', 'trillion', 'quadrillion'], k = Math.floor((log + 1e-9) / 3) - 2;
    if (k < 4) return `In ${spell(10 ** (log - (k + 2) * 3))} ${names[k]} years`;
    if (log > 99.4) return 'In a googol years';
    return `A 1 with ${Math.floor(log)} zeros`;
  }
  const dated = (y) => (y < 0 ? `${Math.round(-y).toLocaleString('en', { useGrouping: y <= -10000 })} BC` : y < 1000 ? `AD ${Math.max(1, Math.round(y))}` : String(Math.round(y)));
  function yearText(p) {
    if (p.on !== undefined) return ahead(Math.log10(p.on));
    if (p.y > -1e5) return dated(p.y);
    const ago = -p.y;
    return ago >= 1e6 ? `${+(ago / 1e6).toFixed(ago < 1e7 ? 1 : 0)} million years ago` : `${(Math.round(ago / 1000) * 1000).toLocaleString('en')} years ago`;
  }
  function between(a, b, f) {
    if (!b || a === b || f <= 0) return yearText(a);
    if (f >= 1) return yearText(b);
    if (a.on !== undefined && b.on === undefined) return f < 0.5 ? ahead(Math.log10(a.on) * (1 - 2 * f)) : yearText({ y: NOW - 10 ** (Math.log10(NOW - b.y) * (2 * f - 1)) });
    if (b.on !== undefined) { const from = a.on === undefined ? 0 : Math.log10(a.on), to = Math.log10(b.on); return ahead(from + (to - from) * f); }
    if (a.y < -1e5) { const from = Math.log10(NOW - a.y), to = Math.log10(NOW - b.y), v = NOW - 10 ** (from + (to - from) * f); return yearText({ y: v }); }
    return dated(a.y + (b.y - a.y) * f || 1);
  }

  function plan(seed, found, been, novice, laps) {
    const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0), used = new Set(), flown = new Set();
    return Array.from({ length: ERA.length * (laps || 1) }, (_, age) => {
      const e = age % ERA.length, era = ERA[e], lap = Math.floor(age / ERA.length);
      const list = FINDS[e], roll = [rng(), rng(), rng(), rng(), rng(), rng()], left = list.filter((f) => !used.has(f.id)), all = left.length ? left : list, open = all.filter((f) => !found[f.id]), shy = all.filter((f) => !(found[f.id] & 2));
      const pool = open.length ? open : shy.length ? shy : all, first = FIND[era.first];
      const find = novice && !lap && open.includes(first) ? first : pool[Math.floor(roll[0] * pool.length)];
      let spots = novice && !lap ? era.best.slice() : [0, 1, 2, 3, 4].map((i) => [roll[1 + i] + (been.includes(PLACES[e][i].id) ? 0.45 : 0) + (flown.has(PLACES[e][i].id) ? 1 : 0), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((q) => q[1]);
      if (e === 7 && !spots.includes(4)) spots[2] = 4;
      if (!spots.includes(find.at)) spots[spots[1] === 4 && e === 7 ? 0 : 1] = find.at;
      spots = [...new Set(spots)].sort((a, b) => a - b);
      used.add(find.id); for (const i of spots) flown.add(PLACES[e][i].id);
      return { era: e, age, spots, places: spots.map((i) => PLACES[e][i]), find, fresh: !found[find.id], quest: { slot: spots.indexOf(find.at), id: find.id, fresh: !found[find.id] } };
    });
  }

  const api = { DriftEras: { ERA, PLACES, FINDS, ALL, FIND, SPOT, CROSS, WORMHOLE, LABELS, yearText, between, plan, NOW, STARS } };
  if (node) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
