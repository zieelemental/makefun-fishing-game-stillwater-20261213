// STILLWATER — species, shop stock and quests for Heronmere Pond.
// Every name, colour and habit here is invented for this game.
//
// depth: 0 = shallows by the reeds, 1 = the deep middle. A cast that lands
// near a species' depth makes it far more likely to bite.
// time:  0 = dawn, 0.5 = midday, 1 = dusk. Species feed hardest near their hour.
// fight: how hard it pulls during the reeling duel (0.5 gentle .. 2.2 legendary).

export const RARITIES = [
  { name: 'Common',    color: '#b8c9c4', weight: 100 },
  { name: 'Uncommon',  color: '#7fd08a', weight: 46 },
  { name: 'Rare',      color: '#5fb6e8', weight: 20 },
  { name: 'Epic',      color: '#c792ea', weight: 7 },
  { name: 'Legendary', color: '#ffc857', weight: 2.2 },
];

export const SPECIES = [
  { id:'dace',     name:'Pale Dace',        rarity:0, minKg:0.08, maxKg:0.45, coinsPerKg:14,  depth:0.15, time:0.45, fight:0.5,
    body:'#cfe3dd', belly:'#f4f8f2', fin:'#9db8ad', pattern:'plain',  len:0.72, blurb:'A silver flicker that lives for breadcrumbs and gossip.' },
  { id:'perch',    name:'Ember Perch',      rarity:0, minKg:0.15, maxKg:0.9,  coinsPerKg:18,  depth:0.3,  time:0.35, fight:0.65,
    body:'#d98a4b', belly:'#f6ddba', fin:'#b35f2e', pattern:'stripes', len:0.82, blurb:'Striped like a campfire, twice as feisty.' },
  { id:'roach',    name:'Copper Roach',     rarity:0, minKg:0.12, maxKg:0.7,  coinsPerKg:16,  depth:0.25, time:0.6,  fight:0.55,
    body:'#c97b52', belly:'#f2d7c4', fin:'#a35536', pattern:'scales', len:0.8,  blurb:'Spends all day polishing its copper coat.' },
  { id:'gudgeon',  name:'Mud Gudgeon',      rarity:0, minKg:0.1,  maxKg:0.6,  coinsPerKg:13,  depth:0.45, time:0.8,  fight:0.6,
    body:'#8a7a5c', belly:'#d9cdb2', fin:'#6b5d45', pattern:'spots',  len:0.78, blurb:'Bottom-dweller. Knows every secret in the silt.' },
  { id:'bream',    name:'Willow Bream',     rarity:1, minKg:0.5,  maxKg:2.4,  coinsPerKg:24,  depth:0.5,  time:0.25, fight:0.8,
    body:'#a8b56b', belly:'#e8ecc8', fin:'#7d8a4a', pattern:'scales', len:0.95, blurb:'Broad as a dinner plate, calm as the willow shade.' },
  { id:'pikelet',  name:'Reed Pikelet',     rarity:1, minKg:0.4,  maxKg:2.8,  coinsPerKg:30,  depth:0.2,  time:0.15, fight:1.05,
    body:'#5f7d4f', belly:'#dfe6c8', fin:'#435c38', pattern:'spots',  len:1.25, blurb:'A small ambush with a long memory for lures.' },
  { id:'trout',    name:'Dawn Trout',       rarity:1, minKg:0.35, maxKg:1.9,  coinsPerKg:34,  depth:0.55, time:0.05, fight:1.0,
    body:'#7fa8b8', belly:'#f3e2d3', fin:'#d98a6b', pattern:'spots',  len:1.05, blurb:'Only rises while the mist still holds the pond.' },
  { id:'carp',     name:'Honey Carp',       rarity:2, minKg:1.2,  maxKg:6.5,  coinsPerKg:38,  depth:0.65, time:0.55, fight:1.15,
    body:'#d9a84b', belly:'#f7e3b0', fin:'#b57f2e', pattern:'scales', len:1.15, blurb:'Old, golden, and in absolutely no hurry.' },
  { id:'catfish',  name:'Dusk Catfish',     rarity:2, minKg:1.5,  maxKg:8.0,  coinsPerKg:42,  depth:0.8,  time:0.95, fight:1.3,
    body:'#5c5a72', belly:'#b9b4cc', fin:'#45435c', pattern:'plain',  len:1.3,  blurb:'Whiskers first, questions later. Feeds at last light.', whiskers:true },
  { id:'koi',      name:'Paper Koi',        rarity:2, minKg:0.8,  maxKg:3.6,  coinsPerKg:65,  depth:0.4,  time:0.5,  fight:0.95,
    body:'#f2ede2', belly:'#ffffff', fin:'#e0654a', pattern:'patches', len:1.1, blurb:'Escaped a garden pond years ago. Regrets nothing.' },
  { id:'eel',      name:'Glass Eel',        rarity:3, minKg:0.6,  maxKg:3.2,  coinsPerKg:80,  depth:0.85, time:0.9,  fight:1.45,
    body:'#9fd8d2', belly:'#e6fffa', fin:'#6bb3ac', pattern:'glow',   len:1.6,  blurb:'Nearly transparent, entirely uncooperative.' },
  { id:'sturgeon', name:'Old Sturgeon',     rarity:3, minKg:4.0,  maxKg:14.0, coinsPerKg:70,  depth:0.9,  time:0.7,  fight:1.7,
    body:'#6b7d8a', belly:'#c3ced4', fin:'#4f5f6b', pattern:'ridges', len:1.45, blurb:'Older than the dock. Older than the village, maybe.' },
  { id:'moonfish', name:'Moonfish',         rarity:4, minKg:1.0,  maxKg:4.5,  coinsPerKg:160, depth:0.7,  time:1.0,  fight:1.6,
    body:'#dfe8ff', belly:'#ffffff', fin:'#9db8e8', pattern:'glow',   len:1.0,  blurb:'It only bites when the first star shows. So they say.' },
  { id:'heronking',name:'The Heron King',   rarity:4, minKg:6.0,  maxKg:18.0, coinsPerKg:190, depth:0.95, time:0.08, fight:2.2,
    body:'#3f6d8e', belly:'#e8f0e2', fin:'#d9a84b', pattern:'ridges', len:1.55, blurb:'One fish rules Heronmere. The herons know. Now you do.' },
];

// Four upgrade tracks, three tiers each. `stat` feeds the numbers in main.js.
export const SHOP = [
  { id:'rod',   name:'Rod',   icon:'rod',
    tiers:[
      { name:'Bamboo Rod',    price:0,   desc:'Grandad\u2019s spare. Honest, bendy.' },
      { name:'Willow Rod',    price:90,  desc:'Casts 18% farther, reels 20% faster.' },
      { name:'Carbon Rod',    price:260, desc:'Casts 38% farther, reels 45% faster.' },
      { name:'Heron Rod',     price:650, desc:'Casts 60% farther, reels 75% faster.' },
    ] },
  { id:'line',  name:'Line',  icon:'line',
    tiers:[
      { name:'Twine Line',    price:0,   desc:'Snaps if you bully it.' },
      { name:'Braided Line',  price:70,  desc:'Tension limit +25%. Forgives surges.' },
      { name:'Silk Line',     price:210, desc:'Tension limit +55%. Smooth as rumour.' },
      { name:'Moonthread',    price:520, desc:'Tension limit +90%. Nearly unbreakable.' },
    ] },
  { id:'lure',  name:'Lure',  icon:'lure',
    tiers:[
      { name:'Bread Crust',   price:0,   desc:'The classics never die.' },
      { name:'Copper Spinner',price:80,  desc:'Fish bite 30% sooner, rarer fish notice you.' },
      { name:'Firefly Lure',  price:240, desc:'Fish bite 55% sooner, rare fish gather.' },
      { name:'Starlight Lure',price:600, desc:'Fish bite 80% sooner. Legends look up.' },
    ] },
  { id:'creel', name:'Creel', icon:'creel',
    tiers:[
      { name:'Wicker Creel',  price:0,   desc:'Sells at market price.' },
      { name:'Lined Creel',   price:60,  desc:'Fish stay fresh: +20% sale price.' },
      { name:'Iced Creel',    price:190, desc:'Pristine catch: +45% sale price.' },
      { name:'Merchant Creel',price:480, desc:'Buyers queue up: +80% sale price.' },
    ] },
];

// A rotating day-book of small ambitions. `goal` is checked against day stats.
export const QUESTS = [
  { text:'Land 3 fish before dusk',            reward:40,  goal:s=>s.catches>=3 },
  { text:'Catch 3 different species',          reward:60,  goal:s=>s.speciesToday.size>=3 },
  { text:'Land a fish over 2 kg',              reward:70,  goal:s=>s.bestKg>=2 },
  { text:'Earn 150 coins of fish in the creel',reward:80,  goal:s=>s.creelValue>=150 },
  { text:'Hook 2 fish perfectly',              reward:90,  goal:s=>s.perfects>=2 },
  { text:'Land a Rare fish or better',         reward:120, goal:s=>s.bestRarity>=2 },
  { text:'Land 8 fish in one day',             reward:140, goal:s=>s.catches>=8 },
  { text:'Land a fish over 6 kg',              reward:200, goal:s=>s.bestKg>=6 },
];

export const DAY_SECONDS = 300; // one pond day: dawn to dusk in five minutes
