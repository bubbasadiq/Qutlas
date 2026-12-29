// Things we do not draw whole, and what people make for them. Every id is in the book.
import { findAll, one, recipeOf } from './index.ts';
import type { Recipe } from './recipe.ts';

const leads: [string, string][] = [
  ['car vehicle automobile jeep sedan van minivan taxi suv', 'chassis rim gokart ramp roofrack bullbar toycar towbar'],
  ['truck lorry bus tipper tanker trailer', 'chassis truckbed trailer rim axle bullbar roundtank'],
  ['motorcycle motorbike bike keke okada scooter bicycle atv quad', 'bikeframe tricycle rim sprocket bikerack axle ramp'],
  ['train locomotive wagon tram railway', 'chassis axle fixedcastor stockbeam platformtruck chainlink'],
  ['aeroplane airplane plane aircraft jet glider', 'wing propeller turbinedisc drone nozzle fan'],
  ['helicopter gyrocopter', 'propeller drone bevel planetary hub ladder'],
  ['ship vessel yacht submarine canoe raft kayak pontoon', 'boat propeller ladder cleat shackle kaplan'],
  ['rocket missile satellite spacecraft space', 'nozzle solidcone turbinedisc domeshell antenna solarstand'],
  ['computer pc laptop server desktop monitor keyboard printer scanner projector', 'officedesk laptopstand rack19 case heatsink fan'],
  ['phone smartphone iphone tablet ipad charger powerbank', 'phonestand case tripod heatsink floatingshelf keyring'],
  ['television tv tele screen decoder', 'tvunit zbracket floatingshelf case'],
  ['fridge refrigerator freezer chiller cooler coldroom', 'displaycase traydryer locker heatsink skidbase fan'],
  ['microwave toaster iron appliance cooker', 'wallunit floatingshelf ironing kitchenunit oven coalstove'],
  ['generator genset inverter transformer', 'skidbase cage shelter platformtruck mountpad fanguard'],
  ['engine turbocharger carburettor gearbox', 'enginestand piston conrod crankshaft camshaft flywheel mountpad enginehoist'],
  ['motor alternator dynamo starter', 'motorplate coupling shaft2 pulley fanguard mountpad'],
  ['pump compressor borehole', 'pump impeller skidbase coupling watertower strainer'],
  ['battery batteries ups', 'locker case yamstand floatingshelf servingtray'],
  ['conditioner ac aircon condenser', 'zbracket fanguard cage fan heatsink ductpiece'],
  ['telescope microscope camera binoculars lens', 'tripod domeshell pipelength case knob planetary'],
  ['medal badge coin emblem plaque award pendant', 'ringplate starplate trophy keyring hexplate'],
  ['prosthetic prosthesis limb leg arm hand splint brace implant orthosis', 'crutch studplate clevis universal walkingframe'],
  ['parking carpark garage carport', 'shelter boom bollard portal barrier bikerack'],
  ['fireplace fire heater boiler furnace incinerator kiln', 'firebasket firescreen chimney coalstove pizzaoven firepit'],
  ['aquaponics hydroponics aquarium fish pond pool', 'raisedbed roundtank yamstand pump pipelength strainer trough'],
  ['knife cutlery fork spoon blade sword', 'knifeblock handsaw choppingboard scraperblade sawblade'],
  ['house home building apartment school church mosque hospital bungalow', 'shed portal truss container guardhouse column stairs windowframe'],
  ['robot automation machine', 'robotarm cncframe gears planetary conveyor printerframe'],
  ['shoe bag cloth clothes dress shirt hat watch jewelry', 'shoerack clothesrail jewellery displaycase coatstand ringplate'],
  ['money cash pos atm', 'safe cashdrawer kiosk reception locker'],
  ['bottle gas cylinder', 'handtruck winerack cage roundtank yamstand'],
  ['piano keyboard violin trumpet flute music speaker', 'guitar drum speaker menustand pipelength bell'],
  ['bridge road tunnel dam', 'footbridge truss stockbeam grating barrier manhole'],
  ['animal dog cat goat cow chicken bird horse pig rabbit', 'kennel coop cage trough feeder birdhouse'],
  ['tree flower plant garden farm crop', 'planter raisedbed trellis plantstand greenhouse rake'],
];
const near = new Map<string, string[]>();
for (const [words, ids] of leads) for (const word of words.split(' ')) near.set(one(word), [...(near.get(one(word)) ?? []), ...ids.split(' ')]);
const plainWords = new Set('something anything make made need want would like with that this have from for the and money widget thing please can you our some design draw build into your what how'.split(' '));

// Up to so many designs that what was asked for could start from.
export function leadsFor(text: string, most = 8): { recipe: Recipe; name: string }[] {
  const out = new Map<string, { recipe: Recipe; name: string }>();
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !plainWords.has(word)).map(one);
  for (const word of words) for (const id of near.get(word) ?? []) { const recipe = recipeOf(id); if (recipe) out.set(id, { recipe, name: recipe.name }); }
  for (const word of words) if (word.length > 2) for (const { recipe, name } of findAll(word, 12)) if (new RegExp(`\\b${word}`, 'i').test(name) && !out.has(recipe.id)) out.set(recipe.id, { recipe, name });
  return [...out.values()].slice(0, most);
}
export const leadIds = () => leads.flatMap(([, ids]) => ids.split(' '));
