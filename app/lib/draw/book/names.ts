// What people call things. The first word of a line is the recipe, and the rest are names for it, said in the singular.
// A name may set sizes of its own: "bar stool:height=750".
export const names = `
gear | gear, spur gear, cog, cog wheel, gear wheel, toothed wheel, rotary gear, rotary cog, pinion:teeth=14, pinion gear:teeth=14, timing gear, drive gear, gear blank, change gear, machine gear, gearbox gear, metal gear
gears | gear pair, pair of gear, gears, two gear, gear set, meshing gear, reduction gear:first_teeth=14 second_teeth=56, crown and pinion:first_teeth=12 second_teeth=48, gearing, gear reducer:first_teeth=14 second_teeth=56
train | gear train, gearbox, gear chain, compound gear, transmission, clock gear, gear drive, gear system, three gear, speed reducer
planetary | planetary gear, epicyclic gear, sun and planet gear, planet gear, planetary gearbox, planetary gear set, epicyclic, sun gear, planetary drive
ringgear | ring gear, internal gear, annulus gear, annular gear, flywheel ring, starter ring, inside gear
rackgear | rack and pinion, rack gear, gear rack, toothed rack, linear gear, gate rack, sliding gate rack, straight gear
sprocket | sprocket, chain wheel, chain gear, chain sprocket, bicycle sprocket:teeth=18, motorcycle sprocket:teeth=42, bike sprocket:teeth=18, timing wheel, chain ring:teeth=44, okada sprocket:teeth=42
ratchet | ratchet, ratchet and pawl, ratchet wheel, pawl, one way gear, escapement, ratchet gear
pulley | pulley, vee pulley, v pulley, belt pulley, belt wheel, pulley wheel, alternator pulley:across=70, engine pulley, grooved pulley, crank pulley, two groove pulley:grooves=2, double pulley:grooves=2
flatpulley | flat pulley, flat belt pulley, belt drum, crowned pulley, belt roller
sheave | sheave, rope pulley, rope wheel, well pulley, wire rope pulley, cable pulley, lifting pulley, gate wheel, grooved wheel, zip line pulley
pulleys | belt drive, pulley system, pulley set, belt and pulley, v belt drive, pulleys, belt transmission, two pulley, pair of pulley
flywheel | flywheel, engine flywheel, balance wheel, press flywheel, energy wheel
shaft2 | stepped shaft, machine shaft, motor shaft, drive shaft, propeller shaft:length=1000, prop shaft:length=1000, spindle, transmission shaft, output shaft, input shaft, pump shaft, stub shaft:length=150, turned shaft, half shaft:length=700, steering shaft, gear shaft, counter shaft, lay shaft, mandrel, trunnion:length=150, stub axle:length=180
axle | axle, wheel axle, axle and wheel, wheel and axle, wheel set, rear axle, front axle, trailer axle, cart axle, pair of wheel, car axle:track=1400, wheel, road wheel, solid wheel
crankshaft | crankshaft, engine crank, four throw crankshaft:throws=4 length=700, crank, piston crank
conrod | connecting rod, conrod, piston rod, link rod
piston | piston, engine piston, plunger, compressor piston
cam | cam, cam plate, cam disc, cam wheel, cam lobe, disc cam
eccentric | eccentric, eccentric disc, eccentric cam, offset disc, vibrator weight
camshaft | camshaft, engine camshaft, valve shaft
coupling | coupling, coupler, shaft coupling, flange coupling, motor coupling, pump coupling, rigid coupling, shaft coupler, shaft joiner
hub | hub, wheel hub, flanged hub, axle hub, hub flange, boss, wheel boss, disc hub
pipeflange | flange, pipe flange, weld neck flange, spool, pipe spool, flanged pipe, steel flange, puddle flange
bush | bush, bushing, sleeve, bearing sleeve, bronze bush, plain bearing, liner, cylinder liner:across=90 bore=80 length=150, bearing bush, suspension bush
flangebush | flanged bush, flange bush, top hat bush, collared bush, flanged bushing, flanged sleeve, shoulder bush
collar | collar, shaft collar, stop collar, lock collar, set collar, locking ring, depth stop, stopper ring
pillow | pillow block, bearing block, bearing housing, plummer block, bearing holder, bearing support, shaft support, bearing mount, journal block, pillar bearing
drive | lineshaft, shaft assembly, jack shaft, drive line, rotary shaft, rotating shaft, rotor, power transmission shaft, shaft with gear, shaft with pulley, power take off
roller | roller, conveyor roller, idler, idler roller, press roller, garden roller:across=400 length=600, lawn roller:across=400 length=600, pipe roller, gate roller, guide roller, rubber roller, dough roller, soil roller:across=600 length=900, road roller drum:across=900 length=1000
winch | winch, hand winch, windlass, hoist, rope drum, cable drum, well winch, capstan, hand hoist, cable winch, manual winch
handwheel | handwheel, valve wheel, machine wheel, adjusting wheel, steering wheel:across=380 spokes=3, ship wheel:across=600 spokes=8, control wheel, valve handle
crankhandle | crank handle, winding handle, turning handle, hand crank, starting handle, winder
auger | auger, screw conveyor, earth auger:length=1000, archimedes screw, grain auger, feed screw, helical screw, soil drill, post hole digger, spiral conveyor, extruder screw:across=60 pitch=50 shaft=33.7, oil press screw, expeller screw, screw press
spring | spring, coil spring, compression spring, helical spring, shock spring:across=110 height=350, suspension spring:across=120 height=350, shock absorber spring, gate spring, coil
lever | lever, lever arm, rocker arm, link arm, linkage, link, bell crank, control arm, tie rod
bevel | bevel gear, bevel gear blank, mitre gear, miter gear, cone gear, crown gear, pinion blank, hypoid gear, differential gear
worm | worm gear, worm and wheel, worm drive, worm wheel, worm, worm gearbox, worm screw
universal | universal joint, u joint, cardan joint, cardan shaft:length=900, hooke joint, propshaft joint, cross joint, universal coupling
windturbine | wind turbine, windmill, wind generator, wind charger, small wind turbine, wind power, turbine, horizontal wind turbine, wind energy, wind machine
savonius | savonius, savonius turbine, drum turbine, vertical wind turbine, vertical axis wind turbine, savonius rotor, wind rotor, oil drum turbine
darrieus | darrieus, darrieus turbine, h rotor, giromill, upright wind turbine, eggbeater turbine
waterwheel | water wheel, overshot wheel, mill wheel, paddle wheel, hydro wheel, noria, undershot wheel, stream wheel
crossflow | cross flow turbine, banki turbine, hydro turbine, micro hydro turbine, squirrel cage runner, water turbine, hydropower turbine
pelton | pelton wheel, pelton turbine, pelton runner, pelton, impulse turbine
propeller | propeller, boat propeller, aircraft propeller:blades=2 across=1500 hub=100, plane propeller:blades=2 across=1500 hub=100, marine propeller, ship propeller:across=900 hub=160, drone propeller:across=250 blades=2 hub=20 bore=5 height=12, airboat propeller, mixer propeller, thruster
kaplan | kaplan turbine, kaplan, turbine runner, water turbine runner, hydro runner, kaplan runner
impeller | impeller, pump impeller, centrifugal impeller, water pump impeller, slurry impeller, compressor wheel, turbo wheel, turbocharger wheel, vane wheel, stirrer impeller
blower | blower wheel, blower, centrifugal fan, squirrel cage, squirrel cage fan, blower fan, furnace blower, forge blower, ac blower, centrifugal blower
fan | fan, fan blade, cooling fan, radiator fan, axial fan, fan wheel, desk fan:across=300, standing fan:across=400, industrial fan:across=700, blade, engine fan, computer fan:across=120 hub=40 bore=5, table fan:across=300
extractor | extractor fan, exhaust fan, extractor, ventilation fan, wall fan, ducted fan, kitchen extractor, factory fan:across=900, ducted propeller, vent fan, poultry fan:across=1000
ceilingfan | ceiling fan, overhead fan, big ceiling fan:across=1800 blades=5, roof fan
fanguard | fan guard, fan cover, fan grille, fan cage, propeller guard, wire guard, vent cover
turbinedisc | bladed disc, blisk, turbine disc, jet turbine, gas turbine, turbine wheel, steam turbine, turbine blade, compressor disc, jet engine fan, turbofan, bladed disk, turbine rotor, jet engine, aircraft turbine, turbine disk, compressor stage, compressor rotor
nozzle | nozzle, jet nozzle, spray nozzle:inlet=30 outlet=8 length=80 neck=20, fire nozzle:inlet=60 outlet=20 length=250, water jet, sand blasting nozzle:inlet=40 outlet=10 length=120 neck=30, exhaust cone, burner nozzle, diffuser, exhaust nozzle
venturi | venturi, venturi tube, venturi meter, flow meter, throat, ejector, wind tunnel:across=600 throat=300 length=2000, carburettor throat, de laval nozzle, converging diverging nozzle
windpump | wind pump, farm windmill, water pumping windmill, borehole windmill
worktable | workbench, work table, mechanic table, workshop table, workshop bench, garage bench, tool table, repair bench, repair table, assembly table, assembly bench, carpenter bench, joiner bench, fitter bench, bench with vice, packing table, inspection table, tool bench, bench
weldtable | welding table, welding bench, fabrication table, welder table, jig table, fixture table, plasma table, cutting table, slotted table, fab table
press | press, hydraulic press, shop press, workshop press, bearing press, arbor press, garri press, cassava press, cheese press, oil press, jack press, h frame press, juice press, palm oil press, press frame, brick press, bottle jack press
gantry | gantry, gantry crane, a frame gantry, crane, overhead crane, portable crane, lifting gantry, engine gantry, goliath crane, hoist frame, block and tackle frame
enginehoist | engine hoist, engine crane, cherry picker, floor crane, engine lift, shop crane, workshop crane, hydraulic crane, motor hoist, patient hoist:height=1500 reach=800
jibcrane | jib crane, jib, davit, swing crane, pillar crane, wall crane, boat davit, davit arm, pillar jib
aframe | a frame, lifting frame, tripod hoist, chain block frame, chain hoist frame, sheer legs, borehole frame:height=3400, well frame
conveyor | conveyor, conveyor belt, roller conveyor, belt conveyor, conveyor frame, roller table, roller bed, assembly line, production line, sorting line, gravity roller
hopper | hopper, feed hopper, grain hopper, bulk hopper, big bag stand, cement hopper, sand hopper, discharge hopper, loading hopper, dispenser hopper, bulk bin, weigh hopper
mill | mill, grinding mill, grinder, grinding machine, flour mill, maize mill, corn mill, pulveriser, pulverizer, feed mill, grain mill, bean grinder
blockmachine | block moulding machine, block molding machine, block machine, brick machine, brick making machine, block maker, brick moulding machine, interlocking block machine, paving block machine, block mould, brick mould, block making machine, paver machine, block mold, kerb mould
mixer | mixer, concrete mixer, cement mixer, drum mixer, feed mixer, paint mixer, mortar mixer, soap mixer, horizontal mixer, ribbon mixer, rotary drum, fertilizer mixer, concrete mixing machine
compostdrum | compost tumbler, compost drum, compost bin, composter, compost maker, rotating composter, compost machine
sieve | sieve, sieve frame, sand sieve, vibrating screen, riddle, sifter, screener, sand screen, gravel screen, garri sieve, vibrating sieve, sieving machine
vice | vice, bench vice, machine vice, vise, bench vise, drill vice, pipe vice, leg vice, woodworking vice
anvil | anvil, blacksmith anvil, forge anvil, jeweller anvil:length=200 width=60 height=110, smith anvil
jig | jig, drill jig, drilling jig, template, drill template, drill guide, locating plate, dowel jig, marking template
fixture | fixture, fixture plate, tooling plate, machining fixture, optical breadboard, optical table, holding fixture, sub plate, grid plate, test fixture
cncframe | cnc frame, cnc router, cnc machine, router table, laser cutter frame, plasma cutter frame, plotter, engraving machine, router frame, cnc, laser cutter, cnc router frame
printerframe | 3d printer, printer frame, 3d printer frame, voron frame, extruder frame, corexy
robotarm | robot arm, robotic arm, robot, manipulator, pick and place robot, mechanical arm, excavator arm:upper_arm=700 fore_arm=600 base=300 thickness=12, digger arm:upper_arm=700 fore_arm=600 base=300 thickness=12
toolstand | machine stand, grinder stand, drill stand, tool stand, saw stand, lathe stand, bench grinder stand, compressor stand, mitre saw stand, motor stand, pillar drill stand, machine base
scissorlift | scissor lift, scissor table, lift table, scissor jack:length=500 width=250 height=350, hydraulic lift, lifting table, lift platform, hydraulic table, car jack:length=450 width=200 height=350, jack:length=450 width=200 height=350
drumlathe | lathe bed, lathe, wood lathe, turning lathe, lathe machine, wood turning lathe, mini lathe:length=700
bucketelevator | bucket, digger bucket:width=600 depth=450 height=450, excavator bucket:width=600 depth=450 height=450, loader bucket:width=1500 depth=600 height=500, elevator bucket, tractor bucket:width=1500 depth=600 height=500, front loader:width=1500 depth=600 height=500, backhoe bucket:width=600 depth=450 height=450
tankstirrer | stirring tank, mixing tank, agitator, agitator tank, stirred tank, reactor, brewing tank, fermenter, fermentation tank, mash tun, kettle tank, chemical tank, brew kettle, vat, soap tank, paint tank, cooking vat, bioreactor
kiosk | kiosk, shop kiosk, pos kiosk, pos stand, pos shop, provision shop, ticket booth, booth, sales booth, food kiosk, snack bar, coffee kiosk, recharge card kiosk, newspaper stand, container kiosk, mobile money kiosk, selling point, cubicle, photo booth, phone booth, telephone booth
shed | shed, garden shed, tool shed, store room, storage shed, generator house:width=1500 depth=1200 height=1500 door_width=700, gen house:width=1500 depth=1200 height=1500 door_width=700, pump house, cabin, tiny house:width=4500 depth=2500 height=2600, porta cabin:width=4500 depth=2400 height=2600, portable cabin:width=4500 depth=2400 height=2600, house:width=6000 depth=5000 height=2800 door_width=900, barn:width=6000 depth=5000 height=3200 door_width=1800, stable, garage:width=4000 depth=5000 height=2700 door_width=1800, workshop building, warehouse:width=6000 depth=5000 height=3500 door_width=1800, farm house, bungalow:width=6000 depth=5000 height=2800, hut, cottage, outhouse:width=1200 depth=1200 height=2200, room, building:width=6000 depth=5000 height=3000, play house:width=1500 depth=1200 height=1600, site office:width=5000 depth=2400 height=2600, classroom:width=6000 depth=5000 height=2800, smoke house:width=1000 depth=900 height=1900 door_width=600, sauna, boiler house, store
guardhouse | guard house, security post, security booth, guard booth, sentry box, security house, gate house, gate man house, watchman post, toilet cubicle:width=1000 depth=1200, mobile toilet:width=1000 depth=1200, portable toilet:width=1000 depth=1200, toilet:width=1000 depth=1200, latrine:width=1100 depth=1200, changing room:width=1000 depth=1000, shower cubicle:width=1000 depth=1000, bathroom pod, security cabin, ticket office, wash room
cage | cage, generator cage, gen cage, dog cage, animal cage, bird cage:width=500 depth=400 height=700 gap=25 door_width=0, lion cage:width=3000 depth=3000 height=2500, security cage, gas cage:width=1000 depth=600 height=1500, cylinder cage:width=1000 depth=600 height=1500, ac cage:width=1000 depth=500 height=800 door_width=0, pig pen:width=2500 depth=2000 height=1200, sheep pen:width=2500 depth=2000 height=1200, goat house:width=2500 depth=2000 height=1500, aviary:width=2500 depth=1500 height=2200 gap=30, dog run:width=3000 depth=1500 height=1800, kraal, animal pen, enclosure for dog, cat cage:width=900 depth=600 height=1200 gap=40, monkey cage, prison cell, jail cell, storage cage, inverter cage, air conditioner cage:width=1000 depth=500 height=800 door_width=0, meter cage:width=500 depth=300 height=600 door_width=0, pigeon loft, pen, livestock pen, cattle pen, ball cage, trap:width=900 depth=350 height=400 door_width=0, animal trap:width=900 depth=350 height=400 door_width=0, cat house, playpen:width=1200 depth=1200 height=700 gap=70 door_width=0
shelter | shelter, bus shelter, bus stop, smoking shelter, waiting shelter, waiting shed, rain shelter, bus stop shelter, shade, sun shade, bike shelter, motor park shade, taxi stand, cattle shed, open shed, market shed, keke park, porch, veranda, verandah, awning, waiting area, tent, tent frame, marquee
stall | stall, market stall, market table, food stall, fruit stall, vegetable stall, vendor stall, trade stand, fruit stand, suya stand, suya spot, exhibition stand, food stand, lemonade stand, vendor cart, bbq stall, akara stand, vegetable stand, hot dog stand, sales stand, drink stand, craft stall
greenhouse | greenhouse, screen house, grow house, plant house, polytunnel, hoop house, conservatory, solar dryer, glass house, nursery house, garden house, crop dryer
container | container, shipping container, container shop, container office, container house, container bar, container home, container kitchen, 20ft container, 40ft container, cargo container, container store, cold room, cold store
stairs | stair, stairs, staircase, stairway, steps, metal stair, outdoor stair, fire escape, fire stair, entrance step:height=540, step:height=540, access stair, warehouse stair, flight of stair, stair stringer, straight stair, porch step:height=540, duplex stair
spiral | spiral stair, spiral staircase, spiral stairs, circular stair, helical stair, round stair, curved stair, winding stair
ladder | ladder, wall ladder, access ladder, loft ladder, attic ladder, pool ladder:height=1500, roof ladder, straight ladder, manhole ladder, library ladder, tank ladder, extension ladder, monkey ladder, rope ladder
stepladder | step ladder, folding ladder, a ladder, step stool:height=500 steps=2, kitchen step:height=500 steps=2, household ladder, painter ladder, platform ladder, library step:height=600 steps=3
catladder | cat ladder, caged ladder, ladder with cage, tower ladder, silo ladder, safety ladder, vertical ladder, hooped ladder, water tank ladder
truss | truss, roof truss, steel truss, trusses, roof frame, roof structure, girder, lattice girder, bridge truss, rafter, roofing, stage truss, roof, warehouse truss
portal | portal frame, warehouse frame, building frame, factory frame, steel frame building, steel building, shed frame, frame structure, portal, steel structure, warehouse structure, hangar, aircraft hangar, structural frame
fence | fence, fencing, fence panel, palisade, picket fence, garden fence, iron fence, perimeter fence, pool fence, security fence, farm fence, burglary fence, farm gate fence, boundary fence, animal fence, wall fence, fence wall
barrier | crowd barrier, barricade, barrier, control barrier, event barrier, road barrier, traffic barrier, pedestrian barrier, crowd control barrier, police barricade, hurdle, jump hurdle, jersey barrier
boom | barrier gate, boom gate, boom barrier, car park barrier, parking barrier, toll gate, road boom, security barrier, drop arm, estate barrier
tower | tower, observation tower, mast tower, mobile phone tower, steel tower, pylon, bell tower, radio tower, lighting tower, billboard tower, transmission tower
lookout | platform with rail, access platform, viewing platform, balcony platform, stage, small stage, platform, work platform, watch tower:height=3000, tree house:height=2500 width=2000 depth=2000, deck, loading dock, dock, raised deck, viewing deck, hunting stand:height=3000, lifeguard tower:height=1800, inspection platform, balcony, diving platform, loading platform, pulpit platform, dais
mezzanine | mezzanine, mezzanine floor, storage mezzanine, raised floor, loft floor, upper floor, decking, suspended floor, steel floor
footbridge | foot bridge, bridge, pedestrian bridge, walkway bridge, garden bridge:length=2500 width=900, culvert bridge, walkway, catwalk, gangway, drainage bridge, jetty, boardwalk, steel bridge, gantry walkway, pier, pontoon bridge, wooden bridge
scaffold | scaffold, scaffolding, scaffold tower, access tower, painting scaffold, mobile scaffold, staging, builder scaffold, scaffold frame, iron scaffold
lightpole | light pole, lamp post, street light, street light pole, solar street light, lamp pole, street lamp, garden light, electric pole, utility pole, garden lamp, cctv pole, camera pole, flood light pole, traffic light pole, bollard light, street lamp post
flagpole | flag pole, flag staff, flag, banner pole, flag stand:height=2200, pole
bollard | bollard, car stopper, parking post, parking bollard, traffic bollard, guard post, wheel stop, parking lock, car park bollard, security post bollard, mooring bollard
bikerack | bike rack, bicycle rack, cycle rack, bike stand, bicycle stand, bicycle parking, cycle stand, motorcycle rack, bike parking, cycle parking, scooter rack
windowframe | window frame, window, glass window, casement window, sliding window, aluminium window, window sash, partition, glass partition, skylight, glazing frame, shop front, glass wall, picture window, louvre window, glass panel, glass door
wooddoor | wooden door, panel door, timber door, wood door, room door, flush door, interior door, bedroom door, bathroom door, barn door:width=1200, kitchen door, toilet door, sliding door, double wooden door:width=1200
screen | privacy screen, laser cut screen, decorative screen, room divider, divider, garden screen, folding screen, cnc screen, wall panel, decorative panel, laser cut panel, perforated panel, partition screen, jali, metal screen, facade panel, facade, feature wall, cladding, cladding panel, louvre, louver, shutter, blind, window shutter, wall cladding, radiator cover:height=900 width=1200, ac cover:height=800 width=1000 panels=1, wall divider, ceiling panel, balcony screen, perforated sheet, acoustic panel
arch | arch, garden arch, wedding arch, flower arch, rose arch, entrance arch, arbour, balloon arch, arbor arch, event arch, ceremony arch, backdrop stand, backdrop frame, estate arch, moon gate, photo backdrop, backdrop
bunk | bunk bed, bunk, double decker bed, double bunk, hostel bed, student bunk, army bunk, dormitory bed, kids bunk bed:length=1700 width=800, double decker, metal bunk, hostel bunk
loftbed | loft bed, high sleeper, bed with desk, study bed, mezzanine bed, raised bed with desk, cabin bed, loft bunk, bed with desk under
sofa | sofa, couch, settee, sofa frame, two seater:width=1300, three seater:width=1900, love seat:width=1300, arm chair:width=700, corner sofa, garden sofa, sofa set, sofa bed, futon, sectional, chaise, chesterfield, recliner:width=800, lounge chair:width=700, single sofa:width=750, upholstered chair:width=700, sofa chair:width=700, patio set, garden set
parkbench | park bench, garden bench, bench with back, outdoor bench, public bench, waiting bench, church bench:width=2400, church pew:width=2400, pew:width=2400, garden seat, street bench, waiting chair:width=1800, station bench, entryway bench, hall bench, reception chair:width=1800, airport chair:width=2200, bus bench, stadium seat:width=2400, bleacher:width=3000, memorial bench
picnic | picnic table, picnic bench, pub bench, beer garden table, park table, canteen table, garden table, cafeteria table, table with bench, table and bench, outdoor table, patio table, table with attached bench, beer table
lounger | sun lounger, lounger, sun bed, pool chair, deck chair, beach chair, day bed, pool lounger, beach lounger, relaxing chair, pool bed, chaise lounge
stool | stool, round stool, bar stool:height=750, kitchen stool:height=650, counter stool:height=650, high stool:height=750, footstool:height=250, milking stool:height=300, workshop stool:height=600, piano stool:height=480, lab stool:height=650, ottoman:height=400 across=450, foot rest:height=250, tall stool:height=750, shop stool, pouf:height=400 across=450
bookcase | bookcase, book rack, open shelf unit, shelf unit, shelving unit, library shelf, cube shelf, display shelf, record shelf, toy shelf, file shelf, book cabinet, shelf cabinet, library rack, magazine rack:height=900 width=600, vinyl rack, bookshelf unit, toy rack, room shelf, cube unit, wall unit, store shelf unit
drawers | chest of drawer, drawer, drawers, drawer unit, dresser, tool chest:width=700 height=900 drawers=6, tool cabinet:width=700 height=900 drawers=6, filing cabinet:width=460 depth=600 height=1320 drawers=4, file cabinet:width=460 depth=600 height=1320 drawers=4, clothes drawer, pedestal drawer:width=400 height=600 depth=500 drawers=3, sideboard:width=1400 height=800, plan chest, tallboy:height=1300, office drawer:width=400 height=600 drawers=3, lingerie chest:width=500 height=1300 drawers=6, map chest, card catalogue, spice drawer
tvunit | tv unit, tv stand, tv cabinet, tv console, media unit, media console, entertainment unit, television stand, tv table, low cabinet, console, tv shelf, television unit, tv wall unit, media cabinet, television console
officedesk | desk, office desk, study desk, office table, study table, computer desk, computer table, writing desk, writing table, executive desk:width=1800 depth=800, executive table:width=1800 depth=800, desk with drawer, student desk:width=1000 drawers=1, work desk, home office desk, school desk:width=1000 depth=500 drawers=1, reading table, laptop table, teacher desk, gaming desk:width=1600, gaming table:width=1600, workstation, office workstation, secretary desk, manager table, desk and drawer, reading desk
roundtable | round table, circular table, pedestal table, bistro table:across=700, cafe table:across=700, round dining table, dining table round, cocktail table:across=600 height=1100, bar table:across=600 height=1050, high table:across=600 height=1050, card table, poker table:across=1200, restaurant table:across=800, meeting table round, poseur table:across=600 height=1100
sidetable | side table, end table, round side table, lamp table, accent table, drinks table, occasional table, sofa table, corner table, small round table, stool table, tea table
dressingtable | dressing table, vanity, vanity table, makeup table, mirror table, dressing mirror table, makeup desk, vanity desk, barber table, salon table, salon mirror, barber station, barbing station, salon station, hairdressing table
crib | crib, cot, baby cot, baby bed, baby crib, cradle, toddler bed, bassinet, moses stand, nursery bed, infant bed, baby bassinet
rockingchair | rocking chair, rocker, nursing chair, porch chair, wooden chair with arm, granny chair, rocker chair
plantstand | plant stand, flower stand, pot stand, plant holder, flower pot stand, planter stand, vase stand, flower pot holder, fern stand, aquarium stand round, pot holder, plant shelf:tiers=3 height=1000, tiered plant stand:tiers=3 height=1000, plant rack:tiers=3 height=1000, dispenser ring, gallon stand
coatstand | coat stand, coat tree, hat stand, coat rack stand, hall tree, hanger stand, standing hanger, coat pole, hat tree, cap stand
clothesrail | clothes rail, garment rack, clothes rack, clothing rack, dress rail, boutique rack, clothes stand, clothes hanger stand, dress rack, wardrobe rail, garment rail, cloth rack, cloth stand, clothing rail, clothing stand, boutique stand, agbada rack, shirt rack, fashion rack, laundry trolley
shoerack | shoe rack, shoe stand, shoe shelf, boot rack, shoes rack, trainer rack, slipper rack, shoe organiser, shoe organizer, shoe cabinet, shoe storage
nightstand | bedside table, night stand, bedside cabinet, bedside drawer, bedside locker, bed side stool, night table, bedside stand
kitchenunit | kitchen unit, base unit, base cabinet, kitchen cabinet, kitchen cupboard, kitchen island:width=1600 depth=900, island:width=1600 depth=900, floor cabinet, vanity unit:width=800 height=850 depth=480, bathroom cabinet:width=600 height=850 depth=450, sink cabinet, kitchenette, kitchen, kitchen base cabinet, bar counter:width=2000 height=1050, home bar:width=1800 height=1050, bathroom vanity:width=800 height=850 depth=480, counter, shop counter:width=1800 height=950, drinks bar:width=1800 height=1050, cash counter:width=1200 height=950, checkout counter:width=1500 height=950, pantry:height=1000 width=800, sales counter:width=1800 height=950, display counter:width=1800 height=950
wallunit | wall cupboard, wall cabinet, medicine cabinet:width=450 height=600 depth=150 doors=1, overhead cabinet, hanging cabinet, first aid box:width=300 height=400 depth=130 doors=1, first aid cabinet:width=300 height=400 depth=130 doors=1, mirror cabinet, bathroom wall cabinet:width=500 height=600 depth=180, key cabinet:width=300 height=400 depth=100 doors=1, wall hung cabinet, hanging cupboard, display cabinet, spice cabinet:width=400 height=500 depth=150 doors=1, spice rack:width=400 height=450 depth=100 doors=0 shelves=3, crockery cabinet, china cabinet, drug cabinet:width=450 height=600 depth=200, liquor cabinet, wine cabinet
worktop | worktop, kitchen worktop, countertop, granite top, granite countertop, kitchen counter top, kitchen top, vanity top:length=900 depth=500, table top, marble top, stone top, window sill:length=1200 depth=200, threshold:length=900 depth=150, slab, stone slab, hearth slab:length=1200 depth=450, stair tread:length=1000 depth=300, granite slab, fire surround slab, quartz top
sinkunit | sink, sink unit, kitchen sink, wash basin, wash hand basin, hand wash station, hand wash basin, hand washing station, stainless sink, commercial sink, wash trough, utility sink, laundry sink, washing up sink, basin stand, scrub sink, pot wash, wash station, basin, mop sink, wash bay, dishwashing table
preptable | prep table, kitchen table, kitchen prep table, food prep table, stainless table, stainless steel table, restaurant kitchen table, butcher table, catering table, chef table, kitchen bench, steel worktable, fish cleaning table, autopsy table, kitchen work table, meat table, laboratory table, lab table, lab bench, dissecting table, mortuary table, laboratory bench, stainless work table, pastry table
choppingboard | chopping board, cutting board, bread board, serving board, cheese board, pizza board, butcher block:thickness=50, charcuterie board, meat board, pizza peel, paddle, pastry board, chopping block:thickness=50, wooden board, trivet, coaster:length=100 width=100 thickness=18, platter
bowl | bowl, wooden bowl, salad bowl, fruit bowl, serving bowl, mixing bowl, basin bowl:across=400 height=150, calabash, pot, cooking pot:across=350 height=250, wooden plate, mortar:across=250 height=300 wall=35, mortar and pestle:across=250 height=300 wall=35, wok:across=400 height=120, planter bowl, wash bowl, cauldron
cup | cup, mug, beaker, tumbler cup, goblet, wooden cup, pen holder, pencil holder, pen cup, pencil cup, toothbrush holder, shot glass:across=45 height=60, jar, vase:across=120 height=300, flower vase:across=140 height=350, bottle cooler, canister, urn:across=200 height=280, crucible, barrel vase, flower pot:across=250 height=250, plant pot:across=250 height=250, sleeve cup, cup holder, utensil holder
plate2 | round tray, tray, waiter tray, round tin, cake tin, pizza pan, baking tin, baking tray, baking pan, drip tray, oven tray, lid, pot lid, drip pan, cake pan, bread pan, bread tin, round lid
servingtray | serving tray, wooden tray, breakfast tray, tea tray, ottoman tray, tray with handle, handled tray, desk tray, letter tray, drawer organiser, cutlery tray, organiser, organizer, desk organiser, desk organizer, bed tray
dishrack | dish rack, plate rack, dish drainer, drying rack, dish drying rack, draining rack, crockery rack, drainer, cutlery rack, dish holder, plate drainer, file rack, toast rack:width=200 depth=110 height=100 slots=7
winerack | wine rack, bottle rack, wine shelf, wine holder, wine storage, wine stand, bottle holder, bottle shelf, wine bottle rack, drinks rack, wine cellar rack, pigeon hole, sorting unit, mail sorter
knifeblock | knife block, knife holder, knife stand, knife rack, chef knife block
potrack | pot rack, pan rack, hanging pot rack, pot hanger, pan holder, saucepan rack, ceiling rack, pot and pan rack, meat hanger, meat rail, hanging rack, utensil rack, butcher rail
foodwarmer | food warmer, show glass, hot food display, meat pie warmer, meat pie display, snack display, bain marie, pastry warmer, chicken display, chin chin display, food display, warmer, puff puff display, heated display, snacks show glass, doughnut display, cake display, cake showcase, bakery display, incubator, egg incubator, dehydrator, food dehydrator, terrarium, vivarium, chicken incubator, hatchery
hood | hood, cooker hood, extractor hood, range hood, kitchen hood, exhaust hood, fume hood, smoke hood, forge hood, chimney hood, vent hood, canopy hood, restaurant hood, kitchen extractor hood
rollingpin | rolling pin, dough pin, baseball bat:length=800 across=65, bat:length=800 across=65, pestle:length=500 across=70, baton, table leg:length=720 across=70, baluster:length=900 across=60, turned leg:length=720 across=70, furniture leg:length=400 across=60, pounding stick:length=900 across=70, spindle leg, stair spindle:length=900 across=50, chair leg:length=430 across=50, newel post:length=1200 across=90, tool handle:length=300 across=35
floorlamp | floor lamp, standing lamp, reading lamp, standing light, tall lamp, living room lamp, photography light, studio light, standing lamp shade, bedroom lamp
tablelamp | table lamp, bedside lamp, desk lamp, lamp, night lamp, lampshade, bed lamp, lantern, study lamp, night light
pendant | pendant light, pendant lamp, hanging light, hanging lamp, ceiling light, light shade, ceiling lamp, light fitting, light fixture, industrial light, bar light, light, kitchen light, drop light, pendant
chandelier | chandelier, candelabra ceiling, big ceiling light, ring light, hall light, church light, hanging chandelier, wagon wheel light, ring chandelier
candleholder | candle holder, candle stick, candelabra, candle stand, tea light holder:height=60 across=80 candle=40, altar candle stand:height=800 across=250, church candle stand:height=800 across=250, chess piece:height=80 across=35 candle=10, paschal candle stand:height=900 across=280, finial, candelabrum, menorah
letterbox | letter box, mail box, post box, suggestion box, complaint box, parcel box:width=450 height=600 depth=350, drop box, parcel locker:width=450 height=600 depth=350, feedback box
safe | safe, money box, strong box, fireproof safe, gun safe:height=1500 width=500, cash safe, vault:width=900 height=1800 depth=700, wall safe:depth=200, security safe, cash box:width=300 height=200 depth=220, money safe, treasury box
locker | locker, lockers, staff locker, school locker, gym locker, changing room locker, steel locker, metal locker, metal wardrobe:columns=2, steel wardrobe:columns=2, luggage locker:doors_each=3, phone locker:doors_each=5 columns=4 depth=300 height=1200, student locker, iron wardrobe:columns=2, parcel lockers:doors_each=4, employee locker, metal cabinet:columns=2, steel cabinet:columns=2, office cabinet:columns=2, metal cupboard:columns=2
bin | bin, dustbin, waste bin, trash can, trash bin, rubbish bin, garbage bin, garbage can, waste basket:height=300 across=250, pedal bin, kitchen bin, laundry bin, litter bin, laundry basket:height=600, ash bin, refuse bin, waste paper bin:height=300 across=250, dirty bin, recycle bin, ash can
swingbin | street bin, public bin, outdoor bin, park bin, recycling bin, recycling station, waste station, street dustbin, estate bin, wheelie bin store, bin store, recycling centre, refuse house, waste sorting bin, skip bin
towelrail | towel rail, towel rack, towel holder, towel warmer, towel bar:bars=1 height=60, towel stand, towel hanger, heated towel rail, tissue holder:width=200 bars=1 height=60, toilet roll holder:width=200 bars=1 height=60, kitchen roll holder:width=350 bars=1 height=60, toilet paper holder:width=200 bars=1 height=60
curtainrod | curtain rod, curtain rail, curtain pole, curtain bar, shower rail:length=1500, shower rod:length=1500, drapery rod, curtain holder, wardrobe rod:length=1000, hanging rod, closet rod:length=1200, ballet barre:length=2000 stand_off=150
shelfwall | wall shelf, shelf with bracket, bracket shelf, kitchen wall shelf, shelf on wall, wall mounted shelf, wall rack, router shelf, shelf for wall, hanging shelf, wall hanging shelf, tv wall shelf, mantel, mantelpiece, console shelf
floatingshelf | floating shelf, invisible shelf, hidden shelf, box shelf, floating shelves, picture ledge:depth=120, floating desk:depth=350 width=1000, floating wall shelf
mirrorframe | mirror, mirror frame, wall mirror, picture frame, photo frame, standing mirror:height=1700 width=600, bathroom mirror, art frame, painting frame, full length mirror:height=1700 width=600, frame for picture, frame for photo, canvas frame, certificate frame:width=400 height=300 border=35, long mirror:height=1700 width=600, portrait frame, poster frame, blackboard frame, notice frame, wooden frame
clock | clock, wall clock, clock face, big clock:across=900, dial, clock dial, station clock, church clock:across=1100, watch face:across=120 thickness=2, compass rose, metal clock
keyholder | key holder, key rack, key hook, key hanger, key board, wall key holder, bag hook, mug rack:width=500 hooks=6, mug holder:width=500 hooks=6, tool hook, utensil hook, mask holder, leash hook, helmet hook, coat rack:width=700 hooks=6 height=110, hat rack:width=700 hooks=6 height=110, wall coat rack:width=700 hooks=6 height=110, jewellery holder, necklace holder, medal holder, medal hanger, belt rack, tie rack
housenumber | house sign, house number, name plate, door sign, office sign, plaque, memorial plaque, name plaque, wall plaque, number plate:width=520 height=110, licence plate:width=520 height=110, license plate:width=520 height=110, brass plaque, door plate, house plate, address plate, room sign, company plaque, desk name plate, name tag plate, engraved plate, tombstone plaque, vehicle plate, award plaque, plate number, data plate, rating plate
firescreen | fire screen, fireguard, fireplace screen, spark guard, fireplace guard, baby gate, stair gate, pet gate, dog gate, child gate
vaserack | umbrella stand, umbrella holder, walking stick stand, stick stand, floor vase, umbrella rack, wrapping paper holder, golf club stand
jewellery | jewellery box, jewelry box, trinket box, wooden box, storage box, gift box, keepsake box, chest:width=900 depth=450 height=450, trunk:width=900 depth=450 height=450, toy box:width=800 depth=400 height=400, blanket box:width=1000 depth=450 height=450, tool box:width=450 depth=220 height=220, treasure chest:width=600 depth=350 height=350, tissue box:width=250 depth=130 height=100, coffin:width=2100 depth=650 height=450, casket:width=2100 depth=650 height=450, tea box, watch box, card box, ammo box, shoe box:width=340 depth=200 height=130, cigar box, pet coffin:width=800 depth=400 height=350, memory box, chest box, storage chest:width=900 depth=450 height=450, lunch box, cool box:width=600 depth=350 height=350, ice box:width=600 depth=350 height=350, ice chest:width=700 depth=400 height=400, cooler:width=600 depth=350 height=350, cake box, recipe box, camp box, drink cooler, urn box, delivery box:width=500 depth=450 height=450, dispatch box:width=500 depth=450 height=450, dispatch rider box:width=500 depth=450 height=450, bike box:width=500 depth=450 height=450, box for storage
crate | crate, wooden crate, fruit crate, apple crate, bottle crate, tomato crate, packing crate, pallet box:width=1200 depth=1000 height=800 slats=5, vegetable box, log box, storage crate, basket, egg crate, beer crate, shipping crate:width=1200 depth=1000 height=900 slats=6, farm crate, milk crate, bread crate, laundry crate, plastic crate, packing case, dog crate
laundry | clothes airer, laundry rack, clothes dryer, drying stand, clothes horse, laundry stand, cloth dryer, washing line, clothes line, cloth hanger, clothes drying rack, clothes drying stand, cloth drying stand, laundry hanger, clothes line stand, cloth line, airer, towel drying rack
ironing | ironing board, ironing table, iron board, pressing table, ironing stand, iron table, tailor ironing board, laundry table, massage table
gondola | shop shelf, gondola shelf, gondola, supermarket shelf, store shelf, shop display, supermarket rack, retail shelf, pharmacy shelf, grocery shelf, supermarket shelving, shop shelving, shop rack, provision shelf, store shelving, display stand, display rack, product stand, retail stand, shop fitting, product display, cosmetic stand, wig stand, display unit, promo stand, brochure stand, book stand, merchandise stand, display shelving, point of sale stand, perfume display, shoe display, bread rack, bread stand, bakery rack, water rack, gala stand, pure water rack
reception | reception desk, reception counter, front desk, reception table, hotel desk, reception, welcome desk, receptionist desk, check in desk, bank counter, information desk, service counter, nurse station, nurses station, concierge desk, judge bench, news desk
displaycase | display case, glass display, glass showcase, showcase, jewellery display, jewelry display, trophy case, glass case, museum case, glass cabinet, trophy cabinet, phone display, glass display cabinet, glass counter, display box, vitrine, collector case, watch display, eyeglass display, glass cupboard, model case, aquarium, fish tank, glass box, terrarium case
podium | lectern, podium, pulpit, speech stand, church podium, speaker stand podium, church pulpit, rostrum, ambo, music stand, bible stand, conductor stand, sheet music stand, choir stand, reading stand, speaker podium, easel, drawing table, drafting table
altar | altar, altar table, communion table, holy table, church altar, church table, granite table, marble table, stone table, stone bench, granite bench, offering table, grave slab, tomb, tombstone, headstone, gravestone, grave, plinth stone
cross | cross, crucifix, church cross, grave cross, wall cross:height=600 width=360 thickness=60 depth=12, wooden cross, altar cross:height=600 width=360 thickness=60 depth=12, steeple cross, memorial cross, iron cross, steel cross
aboard | a board, sandwich board, pavement sign, menu board, a frame sign, swing sign, chalkboard sign, sidewalk sign, street sign, caution board, road work sign, warning sign, chalk board, wet floor sign, folding sign, directional sign, safety sign, estate sign
queuepost | queue barrier, queue post, stanchion, rope barrier, queue stand, rope post, queue pole, rope stand, queue stanchion, red carpet pole, velvet rope stand
menustand | menu stand, menu holder, sign holder, poster stand, tablet stand, table number stand:height=250 width=100 base=120, floor sign stand, sanitiser stand, sanitizer stand, sanitiser dispenser stand, ipad stand, ticket holder, card holder:height=200 width=100 base=100, brochure holder, qr code stand:height=250 width=130 base=130, notice stand, exhibition sign, price tag stand:height=200 width=90 base=90, microphone stand:height=1500, mic stand:height=1500, award stand, photo stand, placard, banner stand:height=1600 width=500, table number:height=250 width=100 base=120, mannequin stand, wig holder, sign stand, floor stand
trophy | trophy, trophy cup, award, award cup, winner cup, championship cup, chalice:height=200 across=90, sports trophy, prize cup, award trophy, communion cup:height=200 across=90
cashdrawer | donation box, ballot box, offering box, acrylic box, tip box, charity box, raffle box, voting box, collection box, church offering box, tithe box, clear box, perspex box, plastic box, display cube, lucky dip box, offering basket, piggy bank, kolo
whiteboard | whiteboard, blackboard, whiteboard stand, flip chart stand, notice board stand, mobile whiteboard, marker board, teaching board, scoreboard, school board, pin board, projector screen, notice board, projection screen
walkingframe | walking frame, zimmer frame, walker, zimmer, walking aid, mobility frame, walking support, toilet frame, commode frame, rollator, patient walker
crutch | crutch, crutches, underarm crutch, walking stick, elbow crutch, cane, walking cane, axillary crutch, pair of crutch
wheelchair | wheelchair, sports wheelchair, transport chair, invalid chair, racing wheelchair, disability chair, commode chair, basketball wheelchair, hospital chair, patient chair
couch | examination couch, exam couch, exam table, examination table, hospital couch, treatment couch, medical bed, hospital bed, examination bed, patient bed, treatment table, clinic bed, massage bed, spa bed, tattoo bed, facial bed, ward bed
overbed | over bed table, hospital table, bed table, c table, laptop bed table, sofa side table, tray table, sofa arm table, patient table, bed desk
wardscreen | ward screen, hospital screen, bed screen, medical screen, curtain screen, changing screen, x ray screen, bedside screen, hospital divider, folding ward screen, patient screen
showerchair | shower stool, shower chair, bath stool, shower seat, bath seat, bathroom stool, bath chair, foot plate, bath step, shower bench, transfer bench
grabrail | grab rail, grab bar, safety rail, disabled rail, bathroom rail, toilet rail, support rail, bath rail, wall handrail:length=1800, wall rail:length=1800, bumper rail:length=1800, assist bar, handicap rail, stair handrail:length=1800
stretcher | stretcher, patient stretcher, rescue stretcher, folding stretcher, bier, spine board, hospital stretcher, ambulance stretcher, sedan chair, camp bed, army bed, camping bed, folding bed, mortuary tray
coop | chicken house, chicken coop, hen house, poultry house, coop, chicken pen, fowl house, duck house, hen coop, turkey house, poultry coop, poultry pen, fowl pen, chicken run, chicken hutch, chicken hut, fowl cage, guinea fowl house
batterycage | battery cage, layer cage, chicken cage, poultry cage, layers cage, bird cage battery, broiler cage, hen cage, quail cage, brooder, brooder cage, poultry battery cage, chicks cage, fowl battery cage
kennel | dog house, kennel, dog kennel, pet house, dog box, cat box, puppy house, dog hut, pet kennel, pet home, dog shelter
hutch | rabbit hutch, rabbit cage, rabbit house, hutch, guinea pig cage, guinea pig hutch, ferret cage, hamster cage, small animal cage, grasscutter cage, rabbitry, tortoise house, pet cage, snail house, snailery
beehive | bee hive, langstroth hive, bee box, hive, bee house, honey box, apiary box, top bar hive, insect hotel, bug hotel
trough | trough, feed trough, water trough, feeding trough, animal trough, cattle trough, pig feeder, goat feeder, manger, horse trough, drinker, cattle feeder, pig trough, gutter:legs=0 width=150 depth=120 length=2400, rain gutter:legs=0 width=150 depth=120 length=2400, livestock feeder, hay feeder, water channel:legs=0, sluice box, sluice, gold sluice, roof gutter:legs=0 width=150 depth=120 length=2400, chute:legs=0 width=400, rain chute
feeder | poultry feeder, chicken feeder, bird feeder:across=250 height=300, fowl feeder, fish feeder, feeder, animal feeder, chicken drinker, poultry drinker, pet feeder, bird drinker
planter | planter, planter box, flower box, flower bed, window box:height=200 depth=200, plant box, flower planter, garden planter, metal planter, corten planter, balcony planter, herb planter, planting box, garden box, plant trough, balcony flower box, herb box, sand box, hydroponic tray:height=150, hydroponic system:height=150
raisedbed | raised bed, raised garden bed, vegetable bed, garden bed, sandpit, garden frame, planting bed, vegetable planter, cold frame, kitchen garden, sleeper bed, garden edging, vegetable garden
trellis | trellis, plant climber, garden trellis, climbing frame for plant, obelisk, plant support, wire mesh panel, mesh panel, grid panel, tomato cage, vine frame, rose trellis, vine support, wire panel, welded mesh, wall trellis, mesh, vertical garden, plant wall, green wall, living wall, grid wall
swing | swing, garden swing, porch swing, swing bench, swing seat, balcony swing, hammock stand, jhoola, swinging bench, swing sofa, hanging swing, daybed swing, hammock frame
pergola | pergola, garden shade, patio cover, garden pergola, patio, pool shade, grape arbour, garden canopy, arbor, terrace, roof terrace, trellis roof, pavilion
gazebo | gazebo, bandstand, summerhouse, garden pavilion, round shelter, garden hut, relaxation hut, gazebo frame, hexagonal gazebo, octagonal gazebo:sides=8, bush bar, round hut
birdhouse | bird house, bird box, nest box, nesting box, bat box, owl box, squirrel house, nesting house, pigeon box
birdtable | bird table, bird stand, bird feeding table, bird platform, parrot stand, bird perch, perch
hosereel | hose reel, cable reel, hose holder, spool holder, extension reel, wire reel, hose stand, reel, cable spool, garden hose reel, fire hose reel, rope reel, hose hanger
rake | rake, garden rake, hay rake, leaf rake, garden fork, pitch fork, hay fork
hoe | hoe, garden hoe, weeding hoe, draw hoe, digging hoe, squeegee, floor scraper
shovel | shovel, spade, garden spade, sand shovel, snow shovel, hand trowel:width=100 handle=500, fire shovel:width=150 handle=600, coal shovel:width=180 handle=700, garden shovel
plough | plough, plow, ridger, cultivator, furrow plough, ox plough, tractor plough, hand plough, mouldboard plough, animal plough, ridge maker, subsoiler
yamstand | yam rack, produce rack, yam barn, vegetable rack, onion rack, fruit rack, drying shelf, storage rack for farm, crop rack, potato rack, seed rack, seedling rack, nursery rack, fish drying rack, mushroom rack, slatted rack, egg rack, firewood rack, log rack, wood rack, log store, firewood store, wood store, firewood holder, seedling stand, microgreen rack
wheelbarrow | wheelbarrow, barrow, garden barrow, construction barrow, truck barrow, garden cart, builder barrow
handtruck | hand truck, sack truck, sack barrow, sack trolley, luggage trolley, gas cylinder trolley, hand trolley, stair climber, dolly truck, bag trolley, cylinder trolley, water trolley, gallon trolley, stack truck, appliance trolley, golf trolley, oxygen cylinder trolley, drum trolley, keg trolley
platformtruck | platform trolley, platform truck, flatbed trolley, warehouse trolley, dolly, furniture dolly, moving dolly, push trolley, goods trolley, flat trolley, cargo trolley, transport trolley, material trolley, platform cart, push cart, tool trolley, pallet truck, pallet trolley, motor dolly, mechanic creeper, creeper, car creeper, delivery trolley, sheet trolley, plate trolley, factory trolley
cart | hand cart, donkey cart, horse cart, cart, water cart, animal cart, ox cart, wagon, farm cart, garden wagon, garbage cart, vending cart, ice cream cart, two wheel cart, refuse cart, hawker cart, mai ruwa cart, bullock cart, kids wagon, bicycle trailer:length=900 width=700 side=300 wheel=500, bike trailer:length=900 width=700 side=300 wheel=500, food cart
trailer | trailer, car trailer, box trailer, boat trailer:side=0 length=4000, tipper trailer, utility trailer, flatbed trailer:side=0, motorcycle trailer:side=0 length=2200, tractor trailer:length=3500 width=1900 side=600, farm trailer:length=3000 width=1700, cargo trailer, generator trailer:side=0, livestock trailer:side=1100, horse trailer:side=1200, tipping trailer, jet ski trailer:side=0, water bowser, bowser, tow trailer, low loader:side=0
truckbed | truck bed, truck body, tipper body, tipper, pickup bed, lorry body, cargo bed, tipper bucket, dump body, truck bucket, tray body, ute tray, flat bed body, hilux bed, skip, cargo box, tricycle carriage:length=1500 width=1100 side=400, keke carriage:length=1500 width=1100 side=400, load bed
bullbar | bull bar, bumper, front guard, nudge bar, brush guard, bumper guard, car guard, front bumper, car bumper, crash bar, engine guard, roll bar, roll cage, hilux bull bar, jeep bumper, off road bumper, rear bumper, truck bumper, crash guard, leg guard
towbar | tow bar, tow hitch, hitch, trailer hitch, towing bar, ball hitch, tow ball, tow bracket, towing hitch, drawbar, three point hitch
roofrack | roof rack, car roof rack, roof basket, luggage rack, roof carrier, car carrier, jeep rack, cargo rack, car rack, suv rack, hilux rack, vehicle rack, truck rack, van roof rack, car roof carrier, luggage carrier, bike carrier, wheel carrier
gokart | go kart, kart, go cart, buggy, dune buggy, racing kart, pedal car, soapbox car, race car, electric kart, go kart frame
bikeframe | bicycle frame, bike frame, bicycle, bike, cycle frame, electric bike, mountain bike frame, ebike, bmx, road bike, mountain bike
tricycle | tricycle, cargo bike, trike, cargo tricycle, keke, three wheeler, rickshaw, cargo trike, ice cream bike, electric tricycle, pedicab, keke napep, tuk tuk, food bike
boat | boat, boat hull, hull, canoe:width=750 depth=350 length=4500, dinghy, small boat, fishing boat, speed boat, kayak:width=600 depth=300 length=3500, ship hull, row boat, rowing boat, motor boat
wing | wing, aerofoil, airfoil, aircraft wing, plane wing, wing section, drone wing, spoiler, rear wing, glider wing, hydrofoil, fin, tail fin, rudder, winglet, surf fin, wing rib, turbine airfoil, car spoiler, blade section, keel, wind turbine blade
ramp | loading ramp, wheelchair ramp, car ramp, access ramp, truck ramp, motorcycle ramp, dock ramp, shop ramp, disability ramp, skate ramp, boat ramp, ramp, container ramp, dog ramp, slope, inclined plane, vehicle ramp, kerb ramp, warehouse ramp
pallet | pallet, wooden pallet, wood pallet, shipping pallet, euro pallet:length=1200 width=800, steel pallet, forklift pallet, duckboard, pallet base, dunnage
goal | goal post, football goal, soccer goal, goal, handball goal, hockey goal:width=1800 height=1200, football post, small goal post:width=1800 height=1200, five a side goal, mini goal:width=1800 height=1200, full size goal post:width=7300 height=2440 depth=1800, futsal goal, soccer post, football goal post, standard goal post:width=7300 height=2440 depth=1800
hoopstand | basketball stand, basketball hoop, basketball post, basketball ring, basketball rim, basketball goal, netball post, basketball backboard, basketball court post, basketball pole, volleyball post
squatrack | squat rack, power rack, gym rack, squat stand, squat cage, power cage, bench press rack, weight rack, bench press, gym machine, gym equipment, half rack, home gym, gym cage, fitness equipment, gym rig
gymbench | weight bench, gym bench, flat bench, exercise bench, bench press bench, workout bench, sit up bench, incline bench, weight lifting bench, fitness bench, training bench
dumbbell | dumbbell, hand weight, weight, gym weight, dumbell, pair of dumbbell, weight lifting dumbbell, hand dumbbell
barbell | barbell, weight bar, olympic bar:length=2200, lifting bar, bar and weight, weight plate, weight lifting bar
kettlebell | kettlebell, doorstop
pullup | pull up bar, chin up bar, pull up station, pull up stand, pull up rack, exercise bar, calisthenics bar, chin up stand, gymnastic bar, high bar, punching bag stand, boxing bag stand, boxing stand, punch bag stand, dip station, heavy bag stand, horizontal bar
parallel | parallel bar, dip bar:length=700 height=1100, parallettes:length=500 height=350, physiotherapy bar, walking bar, physio bar, dips bar:length=700 height=1100, push up bar:length=400 height=300 gap=450, gait training bar, gymnastics bar, rehabilitation bar
pingpong | table tennis table, ping pong table, tennis table, table tennis board, table tennis, snooker table:length=2600 width=1400, pool table:length=2400 width=1350, billiard table:length=2400 width=1350, conference table:length=2740, boardroom table:length=2740, ping pong, air hockey table, foosball table, football table, snooker board:length=2600 width=1400
swingset | swing set, playground swing, children swing, kids swing, park swing, double swing:seats=2, school swing, baby swing:seats=1, outdoor swing, tyre swing:seats=1, kids swing set
slide | slide, playground slide, children slide, kids slide, water slide, playground, pool slide, play slide, park slide, garden slide, school slide, sliding board, playground equipment, kids playground
seesaw | seesaw, teeter totter, balance board, playground seesaw, teeter, kids seesaw, children seesaw
climbing | climbing frame, monkey bar, jungle gym, monkey bars, climbing gym, playground frame, ninja frame, climbing tower, climbing wall, obstacle course, kids climbing frame, climber
toycar | toy car, wooden toy car, toy truck, model car, wooden car, toy lorry, toy vehicle, wooden truck
spinningtop | spinning top, top, toy top, okoso, chess pawn
cornhole | cornhole board, bean bag board, cornhole, bean bag toss
guitar | guitar, guitar body, electric guitar, ukulele:length=300 width=200, bass guitar:length=520, violin:length=360 width=210 thickness=38, cello:length=750 width=430 thickness=100, acoustic guitar:thickness=100
drum | drum shell, snare drum:across=350 height=140, bass drum:across=600 height=450, bongo:across=200 height=180, drum kit, talking drum:across=200 height=400, musical drum, conga:across=280 height=750, drum set, tom drum, djembe:across=320 height=600, tambourine:across=250 height=80, hand drum, church drum, steel drum
coalstove | charcoal stove, coal pot, coal stove, abacha stove, charcoal burner, firewood stove, wood stove, cooking stove, rocket stove, stove, cook stove, brazier, abacha, charcoal pot, improved stove, camping stove, coal burner, camp stove, sawdust stove, clean cookstove, biomass stove, jiko
firepit | fire pit, fire bowl, bonfire pit, outdoor fire, camp fire, garden fire, fire basket stand, fire dish
smoker | smoker, barrel grill, drum grill, barrel smoker, meat smoker, fish smoker, bbq smoker, oil drum grill, drum barbecue, offset smoker, fish smoking kiln, smoking kiln, fish kiln, fish oven, charcoal grill drum, drum bbq, barrel bbq, smoking drum
htank | horizontal tank, fuel tank, diesel tank, oil tank, petrol tank, kerosene tank, gas tank, lpg tank, propane tank, pressure tank, air receiver, generator fuel tank:across=500 length=1000, tanker, tanker body, truck tank, underground tank, day tank, bullet tank, engine oil tank, compressor tank:across=400 length=1000, hydraulic tank
bbq | barbecue, barbecue stand, suya grill, fish grill, asun grill, grill stand, charcoal grill, bbq stand, kebab grill, bbq grill, barbecue grill, barbeque, barbeque grill, corn roaster, bole stand, roasting stand, boli stand, roasting grill, chicken grill, bole grill, suya barbecue, corn roasting stand, mangal, roaster, bbq, barbie
oven | oven, bread oven, baking oven, deck oven, bakery oven, gas oven, industrial oven, cake oven, powder coating oven, kiln, pottery kiln, drying oven, curing oven, meat pie oven, heat treatment oven, dryer, fish dryer, brick oven, food dryer, plantain dryer, electric oven, steam oven, laboratory oven, proofer
pizzaoven | pizza oven, dome oven, clay oven, wood fired oven, outdoor oven, pizza dome, wood oven, garden oven, mud oven, wood fire oven, wood burning oven
chimney | chimney, flue, flue pipe, chimney pipe, stove pipe, exhaust stack, generator exhaust, smoke pipe, vent pipe, stack, generator chimney, flue liner, smoke stack, exhaust chimney, ventilation pipe, cowl
ductpiece | duct, air duct, ventilation duct, ducting, ductwork, box duct, ac duct, hvac duct, square duct, air conditioning duct, duct section, vent, cable duct, air vent, culvert, rectangular duct, ventilation, plenum
reducer | reducer, concentric reducer, pipe reducer, duct reducer, tapered pipe, exhaust reducer, truncated cone, transition, frustum, taper, steel cone, traffic cone:across=350 small_end=60 length=700, rocket nose cone, nose cone, lampshade cone, speaker horn, exhaust adapter
firebasket | log basket, fire basket, log holder, fire grate, firewood basket, fireplace grate, wood basket, wire basket, metal basket, gabion, gabion basket:width=1000 depth=1000 height=1000, gabion box:width=1000 depth=1000 height=1000, stone basket, shopping basket, storage basket, iron basket, bike basket, log carrier, ball basket
roundtank | round tank, storage tank, cylindrical tank, steel tank, water tank round, cylinder tank vertical, vertical tank, tank, water storage tank, chemical storage tank, molasses tank, milk tank, palm oil tank, grain tank, water drum tank, fish pond tank:height=1000 across=2500, fish pond:height=1000 across=2500, rain tank, septic tank, well ring:height=900 across=1000, gas holder, water reservoir, reservoir, ice bath:across=900 height=900, rainwater tank
drum2 | drum, oil drum, barrel, steel drum barrel, fuel drum, water drum, metal drum, storage drum, keg:across=400 height=550, beer keg:across=400 height=550, wine barrel, wooden barrel, paint drum, petrol drum, burning drum, chemical drum, paint can:across=200 height=250, water barrel, rain barrel, diesel drum, garri drum, drinks barrel, whiskey barrel
silo | silo, grain silo, cement silo, storage silo, feed bin, maize silo, feed silo, grain bin, grain storage, cone tank, rice silo, conical tank, grain store, settling tank, cone bottom tank
funnel2 | funnel, oil funnel, filling funnel, metal funnel, kitchen funnel, pouring funnel, big funnel:across=500 height=450 spout=60, separating funnel
watertower | water tower, tank tower, tank platform, overhead tank, elevated tank
grating | grate, drain grate, drain cover, gutter cover, gulley grate, drainage cover, floor drain, shower drain:length=900 width=100, trench cover, tree grate, grating, floor grating, gutter grate, drain grating, gully grate, drain channel cover, sewer grate, drainage grate, storm drain, walkway grating, soakaway cover, drainage grating, manhole grate, well cover grate, linear drain:length=900 width=100, drain
manhole | manhole cover, manhole, inspection cover, chamber cover, access cover, septic tank cover, pit cover, trap door, hatch, floor hatch, roof hatch, access hatch, soakaway lid, sewer cover, inspection chamber cover, service cover, tank cover, access panel, floor trap, drain lid, cellar door, chequer plate cover
pump | hand pump, borehole pump, well pump, manual pump, village pump, old water pump, borehole hand pump, tap stand, standpipe, public tap
gusset | gusset, gusset plate, corner plate, triangle plate, stiffener, corner gusset, rib plate, bracing plate, web plate, fillet plate, triangular plate, triangle bracket, truss plate, knee plate
ubolt | u bolt, exhaust clamp bolt, pipe u bolt, leaf spring bolt, u clamp, staple, u bar, u rod
hook | j hook, lifting hook, crane hook, hook, wall hook, s hook, ceiling hook, meat hook, chain hook, tow hook, gate hook, heavy hook, plant hook, hammock hook, swing hook, hoist hook, metal hook
eyebolt | eye plate, pad eye, lifting eye, lifting lug, lug, tie down, anchor eye, lifting point, lug plate, pad eye plate, towing eye, d ring, anchor, anchor point, tie down point, tow eye, sling point, lashing point, lifting ring, safety anchor
clevis | clevis, clevis bracket, fork end, yoke, clevis mount, hydraulic bracket, cylinder mount, clevis pin, pivot bracket, hydraulic cylinder mount, fork bracket, u bracket, pivot, hinge bracket, clevis fork, cylinder bracket, swivel bracket, actuator bracket
shackle | shackle, d shackle, bow shackle, chain shackle, anchor shackle, lifting shackle, quick link
pipeclamp | pipe clamp, clamp, tube clamp, hose clamp, exhaust clamp, pipe clip, split clamp, bolt clamp, two bolt clamp, pole clamp, pole bracket, cable clamp, riser clamp, scaffold clamp, stirrup clamp, jubilee clip, pipe repair clamp, scaffold coupler, wire clamp, tee clamp
saddle | pipe saddle, pipe support, pipe stand, saddle, pipe shoe, pipe rest, cradle support, tank saddle:pipe=400 width=100 height=100 thickness=10, vessel saddle:pipe=500 width=120 height=120 thickness=10, pipe rack, pipeline support, pipe holder, v block, pipe bracket, pipe cradle, pipe hanger, rod holder, tank cradle
gasket | gasket, flange gasket, head gasket, ring gasket, seal ring, rubber gasket, exhaust gasket, cylinder head gasket, brake disc:across=280 bore=70 holes=5 thickness=6, brake rotor:across=280 bore=70 holes=5 thickness=6, disc brake:across=280 bore=70 holes=5 thickness=6, wheel spacer:across=150 bore=65 holes=5 thickness=6, clutch plate, orifice plate, brake disk:across=280 bore=70 holes=5 thickness=6, annulus
spacer | spacer tube, distance piece, tube spacer, round spacer, distance tube, ferrule, tube sleeve, hollow shaft:length=300, ring sleeve
pin | pin, dowel, dowel pin, clevis pin rod, hinge pin, pivot pin, hitch pin, steel pin, king pin, headed pin, gudgeon pin:head=0, locating pin, wrist pin:head=0, shear pin, tent peg, peg, stake, ground stake, bolt pin, drawbar pin, anchor pin, grounding rod, earth rod
studplate | base plate with bolt, cast in plate, embed plate, foot plate with bolt, embedded plate, foundation cage
hingepair | strap hinge, gate hinge, tee hinge, barn door hinge, heavy hinge, band hinge, t hinge, pivot hinge, gate band
turnbuckle | turnbuckle, bottle screw, rigging screw, tensioner, wire tensioner, tension rod, tie rod adjuster, wire strainer, cable tensioner, fence tensioner, bracing rod, guy wire tensioner
zbracket | z bracket, offset bracket, z clip, joggle, joggled bracket, z bar, step bracket, z plate, z section, hat bracket, cranked bracket, panel clip
cleat | angle cleat, cleat, angle clip, beam cleat, purlin cleat, fixing angle, wall cleat, connector plate, l plate, corner iron
postbase | post holder, post base, post shoe, post support, column shoe, fence post holder, post anchor, post socket, post foot, beam hanger, fence post base, deck post base, pole holder, umbrella base, parasol base, pole socket, wood post base
chainlink | chain link, chain, link chain, anchor chain, oval ring, oval link, round link, steel chain, gate chain, lifting chain, chain ring link
knob | knob, door knob, drawer knob, cabinet knob, machine knob, pull knob, furniture knob, gear knob, control knob, drawer pull, adjusting knob, stopper, cork, plug, bung, volume knob
doorhandle | door handle, pull handle, handle bar, glass door handle, gate handle, drawer handle:length=160 stand_off=35 across=12, cabinet handle:length=160 stand_off=35 across=12, long door handle:length=1200 across=32, kitchen handle:length=160 stand_off=35 across=12, wardrobe handle:length=300 across=16, entrance door handle:length=1200 across=32, oven handle, fridge handle, cupboard handle:length=160 stand_off=35 across=12, main door handle:length=600 across=32, handle for door, push handle, barn door handle, lever handle
latch | slide bolt, latch, barrel bolt, door bolt, tower bolt, gate latch, gate bolt, gate lock, sliding bolt, bolt latch, door latch, gate stopper, drop bolt:length=450, security bolt
heatsink | heat sink, cooling fin, radiator fin, led heat sink, cpu cooler, finned plate, aluminium heatsink, cooling plate, cooling block, finned block, cpu heat sink, cooler block
case | electronics case, project case, vented box, amplifier case:width=350 depth=280 height=90, power supply case, router box, vented case, pcb box, amplifier box:width=350 depth=280 height=90, sensor box:width=100 depth=70 height=40, instrument case, computer case:width=450 depth=400 height=200, pc case:width=450 depth=400 height=200, radio case, battery case, equipment case, sensor housing:width=100 depth=70 height=40, housing, casing, tracker box, charger case, ups case, power bank case
picase | raspberry pi case, pi case, arduino case, board case, arduino box, pcb case, esp32 case, circuit board case, raspberry pi box, iot box, iot case, sensor case, microcontroller case, small board case, dev board case, jetson case
panelbox | electrical panel, distribution box, db box, breaker box, control panel, meter box:width=300 height=450 depth=180, switch box, junction box:width=200 height=250 depth=120, fuse box, electric panel, control cabinet, electrical cabinet, distribution board, switchboard, panel box, changeover box, control box, feeder pillar:width=800 height=1200 depth=400, electrical box, inverter box, meter panel:width=300 height=450 depth=180, electric box, mcc panel:width=800 height=2000 depth=500, switchgear:width=800 height=2000 depth=500, ats panel, solar combiner box, combiner box, fire hose cabinet:width=700 height=800 depth=250, fire extinguisher box:width=350 height=700 depth=250, fire extinguisher cabinet:width=350 height=700 depth=250, solar control panel, telecoms cabinet:width=700 height=1500 depth=600, outdoor cabinet, electrical enclosure box
rack19 | server rack, network rack, network cabinet:height=1200, data cabinet, rack cabinet, server cabinet, comms rack, battery rack:height=1200, inverter rack:height=1000, amplifier rack:height=1000, studio rack:height=1000, equipment rack, mining rig:height=900, router rack:height=600, data rack, rack mount, battery cabinet, crypto mining rig:height=900, flight case:height=700, dj rack:height=900, audio rack:height=1000
drone | drone, drone frame, quadcopter, quadcopter frame, hexacopter:arms=6 across=700, uav, racing drone:across=220 plate=80, agricultural drone:arms=6 across=1200 plate=260 thickness=4, octocopter:arms=8 across=1000 plate=250, multirotor, drone body, delivery drone:arms=6 across=1200 plate=260 thickness=4, uav frame, farm drone:arms=6 across=1200 plate=260 thickness=4, fpv drone:across=220 plate=80, spraying drone:arms=6 across=1200 plate=260 thickness=4, drone arm
tripod | tripod, camera tripod, survey tripod, tripod stand, telescope tripod, projector stand, telescope stand, camera stand, light stand:height=1900, camera mount, laser tripod, theodolite stand, speaker tripod, cooking tripod, selfie stand, video stand, bbq tripod
speaker | speaker box, speaker cabinet, subwoofer box:width=500 height=500 depth=500 driver=380, speaker enclosure, speaker, bass box:width=500 height=500 depth=500 driver=380, sound box, loudspeaker, woofer box:width=500 height=500 depth=450 driver=380, bookshelf speaker:width=200 height=320 depth=250 driver=130, home theatre speaker:width=220 height=900 depth=280 driver=165, cajon:width=300 height=480 depth=300 driver=120, guitar cabinet, subwoofer:width=500 height=500 depth=500 driver=380, monitor speaker, dj speaker:width=600 height=1100 depth=600 driver=450
solarstand | panel stand, single panel stand
antenna | antenna, mast, antenna mast, aerial, radio mast, tv aerial, yagi, wifi mast, antenna pole, internet mast, tv antenna, lightning rod:arms=0, lightning arrestor:arms=0, dish antenna mast, communication mast, starlink mount:height=1500 arms=0, starlink pole:height=2000 arms=0
laptopstand | laptop riser, book holder, cookbook stand, wooden laptop stand, laptop holder, book rest, monitor riser, recipe book stand, keyboard stand, quran stand, plywood laptop stand
cabletray | cable tray, cable tray section, cable trunking, wire tray, cable ladder, trunking, cable basket, cable management tray, wire trough, cable channel, perforated tray, cable management
keyring | tag, key ring, key tag, keychain, dog tag:length=45 width=28, name tag, luggage tag:length=90 width=45, valve tag, pet tag:length=45 width=28, asset tag, metal tag, label plate, key holder tag, pendant tag, badge, id tag, token, bookmark:length=140 width=30, coin, necklace pendant
hexbolt | hex bolt, bolt, hexagon bolt, machine bolt, steel bolt, hex head bolt, hex screw, high tensile bolt, structural bolt, hex cap screw, engine bolt, wheel bolt, screw bolt
boltset | bolt and nut, nut and bolt, bolt nut and washer, bolt with nut, bolt set, bolt assembly, fastener set, bolt with nut and washer
capscrew | cap screw, cap head screw, socket head screw, allen bolt, allen screw, socket cap screw, socket screw, allen cap screw, hex socket screw, socket head cap screw
buttonscrew | button head screw, button screw, dome head screw, pan head screw, round head screw, mushroom head screw
csk | countersunk screw, countersunk bolt, csk screw, flat head screw, machine screw, screw, flush screw
coachbolt | coach bolt, carriage bolt, cup head bolt, cup square bolt, round head bolt
flangebolt | flange bolt, flanged bolt, flange head bolt
thumbscrew | thumb screw, knurled screw, hand screw, finger screw
wingscrew | wing screw, wing bolt, butterfly bolt, butterfly screw
tbolt | t bolt, tee bolt, t slot bolt, hammer head bolt
setscrew | grub screw, set screw, socket set screw, headless screw, locking screw
threadedrod | threaded rod, threaded bar, all thread, studding, screw rod, thread rod, screwed rod, lead screw, stud rod, hanger rod
stud | stud, stud bolt, double ended stud, engine stud, exhaust stud, wheel stud
hexnut | nut, hex nut, hexagon nut, steel nut, bolt nut, full nut, plain nut
thinnut | thin nut, jam nut, lock nut thin, half nut, check nut
locknut | lock nut, nylon lock nut, nyloc nut, nyloc, self locking nut, nylon insert nut, stop nut, prevailing torque nut
flangenut | flange nut, flanged nut, serrated nut, wheel nut, lug nut
capnut | cap nut, dome nut, acorn nut, domed nut, blind nut
wingnut | wing nut, butterfly nut, thumb nut
squarenut | square nut, plate nut, cage nut
couplingnut | coupling nut, connecting nut, long nut, extension nut, rod coupler, sleeve nut
tnut | slot nut, t nut, tee nut, t slot nut, sliding nut, channel nut, spring nut
eyenut | eye nut, lifting nut, lifting eye nut
barrelnut | barrel nut, cross dowel, furniture nut, bed nut, dowel nut
springwasher | spring washer, split washer, spring lock washer, lock washer, belleville washer
flatwasher | flat washer, plain washer, washer m12, steel washer, bolt washer
pennywasher | large washer, penny washer, fender washer, repair washer, wide washer, mudguard washer
toothwasher | tooth washer, star washer, serrated washer, tooth lock washer, shakeproof washer
squarewasher | square washer, plate washer, square plate washer
eyebolt2 | eye bolt, lifting eye bolt, eye screw, threaded eye, ring bolt, forged eye bolt
jbolt | foundation bolt, anchor bolt, holding down bolt, j bolt, l bolt, cast in bolt, column bolt, pole foundation bolt, concrete bolt, hook bolt, l anchor
woodscrew | wood screw, chipboard screw, drywall screw, decking screw, timber screw, plasterboard screw, furniture screw, carpenter screw
coachscrew | coach screw, lag screw, lag bolt, sleeper screw, hex wood screw
tekscrew | roofing screw, tek screw, self drilling screw, self tapping screw, sheet metal screw, roof screw, cladding screw, roofing nail
nail | nail, wire nail, concrete nail, steel nail, wood nail, clout nail, round nail, panel pin, brad, tack
rivet | rivet, solid rivet, round head rivet, steel rivet, boiler rivet, hammer rivet, copper rivet, belt rivet
poprivet | pop rivet, blind rivet, rivet pin, gun rivet
rivetnut | rivet nut, rivnut, threaded insert for sheet, nutsert, blind rivet nut
insert | threaded insert, thread insert, wood insert, heat set insert, insert nut, brass insert
standoff | hex standoff, standoff, pcb standoff, board spacer, hex spacer, pcb spacer, pillar spacer
expandbolt | wall anchor, expansion bolt, rawl bolt, wedge anchor, anchor stud, sleeve anchor, fisher bolt, masonry anchor, concrete anchor, throughbolt, shield anchor, drop in anchor, wall anchor bolt
splitpin | split pin, cotter pin, cotter, key pin
rclip | r clip, r pin, hairpin clip, hitch pin clip, spring clip, beta pin
rollpin | roll pin, spring pin, tension pin, slotted pin, sellock pin
taperpin | taper pin, tapered pin, tapered dowel
circlip | circlip, retaining ring, snap ring, c clip, e clip, external circlip, internal circlip, lock ring
keybar | shaft key, key, keyway key, parallel key, feather key, gear key, key steel, machine key, square key, motor key, pulley key
woodruff | woodruff key, half moon key, crescent key
lynchpin | lynch pin, linch pin, tractor pin, quick release pin, safety pin
ballbearing | ball bearing, bearing, deep groove bearing, wheel bearing, motor bearing, bearing 6205, skateboard bearing:bore=8 across=22 width=7, open bearing, radial bearing, roller skate bearing:bore=8 across=22 width=7, alternator bearing, fan bearing, angular contact bearing
sealedbearing | sealed bearing, shielded bearing, zz bearing, sealed ball bearing, rubber sealed bearing
rollerbearing | roller bearing, cylindrical roller bearing, cylindrical bearing, spherical roller bearing
taperbearing | taper roller bearing, tapered bearing, taper bearing, tapered roller bearing, hub bearing, axle bearing, trailer bearing, conical bearing
thrustbearing | thrust bearing, thrust ball bearing, axial bearing, clutch bearing, turntable bearing, slew bearing, slewing bearing, lazy susan bearing, slewing ring
needlebearing | needle bearing, needle roller bearing, needle roller
linearbearing | linear bearing, linear ball bearing, slide bearing, linear bush, guide bush, slide bush, lm8uu, linear slide, linear guide
flangebearing | flange bearing, flanged bearing, ucf bearing, four bolt bearing, two bolt bearing:bolts=2, flange mount bearing, square flange bearing, wall bearing
rodend | rod end, rose joint, heim joint, rod end bearing, ball joint, spherical bearing, track rod end, tie rod end, eye end, clevis rod end
shaftseal | oil seal, shaft seal, lip seal, rotary seal, seal, hydraulic seal, crankshaft seal, dust seal, grease seal, mechanical seal
oring | o ring, rubber ring, sealing ring, rubber seal, tap washer
bearingcup | bearing cup, flanged housing, bearing carrier, bearing retainer, bearing pocket, bearing seat, bearing sleeve housing
pipelength | pipe, steel pipe, round pipe, pipe length, water pipe, gas pipe, galvanised pipe, black pipe, casing pipe, borehole casing, line pipe, round tube, metal pipe, tube pipe, iron pipe, pvc pipe
elbow | elbow, pipe elbow, pipe bend, 90 degree elbow, 45 degree elbow:bend=45, bend, weld elbow, return bend:bend=180, u bend:bend=180, pipe corner, long radius elbow, exhaust bend, pipe knee, bent pipe, gooseneck:bend=180
tee | tee, pipe tee, equal tee, t junction, t piece, tee fitting, tee joint, t pipe, pipe junction, y piece, branch pipe
crosstee | pipe cross, cross fitting, four way pipe, four way fitting, cross tee
pipecap | pipe cap, end cap for pipe, cap, pipe end cap, dished end, tank end, weld cap, bottle cap, pipe dome
socket | pipe socket, pipe coupling, pipe coupler, pipe joiner, pipe connector, threaded socket, pipe sleeve, straight connector, half socket, pipe joint
nipple | nipple, pipe nipple, barrel nipple, threaded pipe, close nipple, running nipple
hexnipple | hex nipple, hexagon nipple, male connector, pipe adaptor, thread adaptor, pipe adapter, thread adapter, pipe fitting, fitting, plumbing fitting
pipeplug | pipe plug, hex plug, blanking plug, drain plug, sump plug, threaded plug, stop plug, blank plug
pipeunion | pipe union, union, union fitting, union joint, barrel union, pump union
bushing | reducing bush, reducer bush, hex bush, threaded reducer, thread reducer, reducing bushing
ballvalve | ball valve, valve, lever valve, stop valve, shut off valve, isolation valve, pipe valve, quarter turn valve, water valve, gas valve, control valve
gatevalve | gate valve, sluice valve, wheel valve, globe valve, stop cock, hand valve, steam valve
checkvalve | check valve, non return valve, one way valve, foot valve, back flow valve, swing check valve, relief valve
tap | tap, faucet, water tap, bib tap, bibcock, garden tap, hose tap, kitchen tap, basin tap, spigot, hydrant, fire hydrant
hosebarb | hose tail, hose barb, hose connector, hose fitting, hose adapter, hose nipple, barbed fitting, hose coupling, hose joiner, hose nozzle, gas nozzle, camlock
blindflange | blind flange, blank flange, blanking plate, pipe blank, cover flange, inspection flange
slipflange | slip on flange, plate flange, welding flange, slip flange, flat flange, weld on flange, pn16 flange, backing flange
strainer | strainer, well screen, pipe strainer, filter pipe, foot strainer, suction strainer, filter housing, water filter, filter, borehole screen, oil filter, sand filter
manifold | manifold, header pipe, pipe manifold, water manifold, pipe header, exhaust header, exhaust manifold, inlet manifold, intake manifold, spray bar, distribution header, irrigation manifold, sprinkler pipe
butthinge | butt hinge, door hinge, cabinet hinge, hinge, steel hinge, brass hinge, window hinge, cupboard hinge, furniture hinge, box hinge:height=40 width=35, small hinge:height=40 width=35
pianohinge | piano hinge, continuous hinge, long hinge, strip hinge, lid hinge
bullethinge | bullet hinge, weld on hinge, barrel hinge, lift off hinge, welding hinge, pin hinge, gate pin hinge
swivelcastor | swivel castor, castor, caster, castor wheel, caster wheel, trolley wheel, swivel caster, swivel wheel, furniture castor:wheel=50 plate=60, chair castor:wheel=50 plate=60, heavy duty castor:wheel=200 plate=135, braked castor, cart wheel castor
fixedcastor | fixed castor, fixed caster, rigid castor, rigid caster, fixed wheel, straight castor
levelfoot | levelling foot, leveling foot, adjustable foot, machine foot, screw foot, levelling mount, table foot, furniture foot, cabinet foot, leg leveller, jack foot
thandle | t handle, tee handle, t bar handle, tommy bar, lifting t handle, tap wrench
starknob | star knob, clamping knob, lobe knob, plastic knob, tightening knob, hand knob, wing knob
ballknob | ball knob, gear stick knob, lever knob, round knob, ball handle
camlever | clamping lever, cam lever, ratchet lever, adjustable lever, quick release lever, toggle clamp, cam clamp, quick clamp, locking lever, kipp lever
bowhandle | bow handle, d handle, lifting handle, case handle, box handle, cabinet pull, drawer pull handle:length=128 height=32 across=8, tool box handle, grab handle, machine handle, u handle, bar handle
cornerbrace | corner brace, l brace, shelf corner, small angle bracket, furniture bracket, wood corner bracket, right angle brace
mendplate | mending plate, joining plate, flat brace, repair plate, strap plate, tie plate, flat bracket, connecting plate, strap, metal strap, plate with holes in a row, timber connector, fishplate, rail joint
teeplate | t plate, tee plate, t bracket, flat t bracket, t brace
cornerplate | flat corner plate, flat corner brace, l plate flat, corner strap, flat l bracket, frame corner plate
joisthanger | joist hanger, beam hanger bracket, timber hanger, rafter hanger, floor joist hanger, face fix hanger
hasp | hasp and staple, hasp, padlock hasp, door hasp, locking hasp, padlock plate
gasstrut | gas strut, gas spring, lid stay, boot strut, damper, shock absorber, bonnet strut, lift support, hydraulic damper, hood strut, bed strut
drawerslide | drawer slide, drawer runner, drawer rail, telescopic slide, ball bearing slide, slide rail, cabinet slide, drawer channel
endcap | tube end cap, end cap, square tube cap, tube plug, post cap, plastic cap, tube insert, pipe end plug, chair leg cap, tube cover
bumper | rubber foot, rubber feet, rubber bumper, rubber pad, door buffer, furniture pad, chair foot, rubber stopper, bump stop
mountpad | rubber mount, anti vibration mount, vibration mount, engine rubber, vibration damper, engine rubber mount, isolator, machine mount, shock mount, motor rubber mount, bobbin mount
grommet | grommet, cable grommet, rubber grommet, wire grommet, desk grommet:hole=60 cable=40, hole liner, eyelet
cablegland | cable gland, gland, cord grip, cable connector, waterproof cable connector, cable entry
magnet | magnet, round magnet, disc magnet, magnet disc, ring magnet:hole=8, neodymium magnet, magnetic catch, fridge magnet
shelfpin | shelf pin, shelf support, shelf peg, shelf stud, cabinet shelf pin
wirerope | rope clip, wire rope clip, rope clamp, cable clip, bulldog clip, wire rope grip, wire clip, rope grip
thimble | thimble, rope thimble, wire rope thimble, cable thimble
stocktube | box tube, square tubing, box section, rectangular tube, shs, rhs, hollow bar
stockangle | angle iron, angle bar, l bar, steel angle, l section, angle section
stockflat | flat iron, metal strip, steel strip, flat steel, flat metal bar
stockrod | steel rod, metal rod, iron rod, rebar, reinforcement bar, reinforcing bar, rod iron
stockbar | square rod, twisted bar, square iron, square steel
stockchannel | u channel, c channel, steel channel section, channel iron, u bar steel, pfc
stockbeam | h beam, universal beam, steel beam, joist, rsj, girder beam, ipe beam, ub section, lintel
stocktimber | timber, plank, wood plank, lumber, wooden beam, wood beam, 2 by 4, rafter timber, hardwood plank, wooden post, wooden pole, sleeper
sheetstock | sheet, steel sheet, metal sheet, plate sheet, full sheet, sheet metal, zinc sheet, galvanised sheet, aluminium sheet, sheet of steel
boardstock | plywood, plywood sheet, sheet of plywood, plywood board, wood board, mdf, mdf board, mdf sheet, chipboard, hdf, wood sheet, timber board, marine board, marine plywood, ply board, osb, hardboard
extrusion | aluminium extrusion, t slot extrusion, slotted extrusion, 2020 extrusion:size=20, 4040 extrusion:size=40, aluminium profile, t slot profile, v slot, extrusion, aluminum extrusion, profile rail
slottedangle | slotted angle, slotted angle iron, dexion, handy angle, perforated angle
strut | strut channel, unistrut, slotted channel, strut, support channel, cable strut, framing channel
perfsheet | perforated metal, perforated steel sheet, punched sheet, sheet with holes, perforated mesh, speaker grille, expanded metal, sieve plate, screen plate
roofsheet | roofing sheet, corrugated sheet, corrugated iron, zinc roof, roof sheet, aluminium roofing, long span roofing, wave sheet, corrugated metal
rebarmat | brc mesh, reinforcing mesh, reinforcement mesh, brc, steel mesh, concrete mesh, rebar mat, rebar mesh, wire fabric
stairnosing | stair nosing, step nosing, tread nosing, anti slip nosing, step edge, stair edge trim
hexbar | hex bar, hexagon bar, hex rod, hexagonal bar, hex stock
purlin | purlin, c purlin, z purlin, lipped channel, cee section, roof purlin, c section, girt, wall stud, steel stud, metal stud
hammer | hammer, claw hammer, ball pein hammer, engineer hammer, cross pein hammer, forging hammer, tack hammer, small hammer, meat hammer
sledge | sledge hammer, club hammer:head=110 across=45 handle=260, lump hammer:head=110 across=45 handle=260, big hammer, mash hammer
mallet | mallet, wooden mallet, rubber mallet, carpenter mallet, gavel:head=70 across=40 handle=220, wooden hammer, judge hammer:head=70 across=40 handle=220, croquet mallet:handle=850
axe | axe, hatchet:handle=350 head=130, wood axe, felling axe:handle=850, splitting axe, fireman axe, camping axe:handle=350 head=130, small axe:handle=350 head=130
openspanner | spanner, open spanner, wrench, open end wrench, open ended spanner, combination spanner, flat spanner, bike spanner, thin spanner, tool wrench
ringspanner | ring spanner, box wrench, ring wrench, double ring spanner, closed spanner
allenkey | allen key, hex key, hexagon key, allen wrench, l key
socketbit | socket, socket wrench, box spanner, hex socket, wheel socket, impact socket, spark plug socket:jaw=21 length=65, deep socket:length=80
screwdriver | screwdriver, flat screwdriver, star screwdriver, phillips screwdriver, bradawl, awl, ice pick
chisel | chisel, wood chisel, carpenter chisel, carving chisel, gouge, paring chisel
coldchisel | cold chisel, stone chisel, mason chisel, brick chisel, metal chisel, bolster, concrete chisel, sculptor chisel
punch | centre punch, center punch, punch, drift, pin punch, nail punch, scriber, metal punch, marking punch
crowbar | crowbar, pry bar, wrecking bar, nail puller, digging bar, lever bar, jemmy, tyre lever:length=400 across=16
trowel | trowel, brick trowel, pointing trowel, mason trowel, bricklayer trowel, garden hand trowel, builder trowel
float | plastering float, plastering trowel, float, plaster trowel, screeding trowel, concrete float, finishing trowel, steel float
scraperblade | scraper, paint scraper, putty knife, wallpaper scraper, filling knife, dough scraper, spatula, ice scraper, turner, spackle knife, grill scraper, griddle scraper
trysquare | try square, set square, carpenter square, engineer square, steel square, right angle tool, framing square, l square, tailor square
straightedge | ruler, straight edge, steel ruler, metal ruler, metre rule, measuring stick, cutting guide, yard stick, screed bar, scale rule
gclamp | g clamp, c clamp, screw clamp, table clamp, desk clamp, welding clamp, hand clamp, bench clamp
sashclamp | sash clamp, bar clamp, f clamp, pipe clamp for wood, wood clamp, carpenter clamp, joiner clamp
tongs | tongs, forge tongs, bbq tongs, blacksmith tongs, coal tongs, crucible tongs, kitchen tongs, fire tongs, tweezers:length=130 width=12 thickness=3
pliers | pliers, plier, pincers, cutting pliers, long nose pliers, scissors, shears, tin snips, bolt cutter, secateurs, garden shears, nut cracker hand, wire cutter, pruning shears
hacksaw | hacksaw, saw frame, bow saw, bow saw frame, coping saw, fret saw, hacksaw frame
handsaw | hand saw, saw, wood saw, panel saw, carpenter saw, pruning saw, tenon saw
filetool | file, metal file, flat file, rasp, wood rasp, hand file, knife sharpener, sharpening steel
plumbbob | plumb bob, plumb line, plum bob, pendulum, plumb weight, pendulum weight
holesaw | hole saw, core drill, hole cutter, core bit, ring cutter, cookie cutter, biscuit cutter
drillbit | drill bit, drill, twist drill, masonry bit, masonry drill, hss drill bit, metal drill bit, end mill, milling cutter, reamer, router bit, tap drill
sawblade | saw blade, circular saw blade, cutting blade, table saw blade, wood cutting blade, cutting wheel, brush cutter blade:across=255 teeth=40 bore=25, mower blade, grass cutter blade:across=255 teeth=40 bore=25, slitting saw, rotary blade
grinddisc | grinding disc, grinding wheel, cutting disc:thickness=1.6, grinding stone, polishing disc, angle grinder disc, sanding disc, abrasive disc, bench grinder wheel:across=200 thickness=25 bore=32, sharpening stone wheel, whetstone wheel, buffing wheel, mill stone
wheelbrace | wheel brace, wheel spanner, lug wrench, cross wrench, wheel wrench, four way wrench, tyre spanner
spiritlevel | spirit level, level, bubble level, builder level, spirit level body, laser level, water level tool
sawhorse | saw horse, trestle, carpenter trestle, work trestle, table trestle, saw bench, vaulting horse, trestle leg, work support
enginestand | engine stand, engine rebuild stand, motor rebuild stand, gearbox stand, transmission stand
motorplate | motor plate, motor base, motor mounting plate, adjustable motor base, motor slide plate, engine plate, slotted base plate, tension plate
skidbase | skid, machine skid, pump skid, generator base:length=2000 width=900, generator skid:length=2000 width=900, equipment skid, skid frame, engine base, machine bed, compressor base, transformer base, generator frame:length=2000 width=900, compressor skid, base frame, machine frame
sphere | sphere, ball, steel ball, solid ball, bowling ball:across=216, globe, wrecking ball:across=500, marble ball, cannonball, shot put:across=120, football, planet
hemisphere | half ball, hemisphere, half sphere, dome solid, button dome
domeshell | dome, metal dome, dome cover, dome roof, tank dome, geodesic cover, observatory dome, church dome, mosque dome, parabolic dish, satellite dish:across=900 height=130, antenna dish:across=1200 height=180, solar dish:across=1500 height=250, dish antenna:across=1200 height=180, helmet:across=280 height=180 thickness=3, bowl cover, cloche:across=300 height=180, umbrella dome
solidcone | solid cone, cone, metal cone, spike, tent peg cone, cone tip, spindle point
pyramid | pyramid, pyramid shape, post cap pyramid:width=100 height=40, obelisk top, square cone
wedge | wedge, door wedge:length=120 height=30 width=40, wood wedge, splitting wedge, wheel chock:length=250 height=150 width=150, chock:length=250 height=150 width=150, levelling wedge, taper shim, wheel wedge:length=250 height=150 width=150, ramp block
prism | triangle bar, prism, triangular prism, triangular bar, tent shape, toblerone shape
torus | ring bar, torus, donut, doughnut shape, metal hoop, steel ring, hoop, halo, gymnastic ring:across=230 rod=25, towel ring:across=160 rod=8, door knocker ring, tyre shape, bangle:across=70 rod=6, hula hoop:across=900 rod=16
capsule | capsule, pill, pill shape, bullet shape, rounded cylinder, pressure capsule, sausage shape
egg | egg, egg shape, easter egg, oval ball, rugby ball:across=190, teardrop, balloon
triangleplate | triangle, triangle shape, triangular plate shape, warning triangle:across=500, music triangle, set triangle
pentagon | pentagon, pentagon plate, pentagon shape, five sided plate, house shape
hexplate | hexagon, hexagon plate, hexagon shape, hex plate, honeycomb tile, six sided plate, hexagon tile, hexagonal plate
octagon | octagon, octagon plate, octagonal plate, stop sign:across=600 thickness=2, eight sided plate, octagon shape
diamondplate | diamond, diamond shape, rhombus, lozenge, kite, kite shape, diamond tile
starplate | star, star shape, metal star, christmas star, sheriff badge, wall star, star plate, star badge, starfish
heartplate | heart, heart shape, love heart, metal heart, heart plate, valentine heart
moonplate | crescent, moon, moon shape, crescent moon, half moon, crescent shape
arrowplate | arrow, arrow sign, direction arrow, arrow shape, pointer, direction sign, arrow plate
plusplate | cross plate, medical cross, first aid cross, swiss cross, cross shape
leafplate | leaf, leaf shape, metal leaf, leaf plate, feather, petal, eye shape, almond shape, fish shape
flowerplate | flower, flower shape, metal flower, rose, daisy, rosette, sunflower, flower plate, cloud
snowflake | snowflake, christmas ornament, frost shape, christmas decoration, christmas tree topper
ovalplate | oval, oval plate, ellipse, elliptical plate, oval sign, oval table top:width=1800 height=900, oval shape, oval disc, ellipse plate
slotplate | slotted plate, plate with slots, slotted bracket plate, adjustment plate, adjusting plate, slotted strip, slot plate, tensioner plate
ringplate | ring, flat ring, ring plate, annular ring, spacer ring, steel ring plate, washer ring, hoop plate, circular ring, metal ring, bolt ring
ushape | u shape, u plate, u profile, u section, u trough, box channel, u shaped plate, channel shape, cover channel, saddle bracket
hatshape | hat shape, hat section, top hat section, omega section, hat channel, omega bracket, u bracket with flange, top hat, bridge bracket
spiralcoil | flat spiral, spiral, swirl, spiral shape, clock spring, mosquito coil, heating element, spiral coil, electric hob, coil element, induction coil
steppedcone | stepped block, stepped pyramid, podium step, step pulley:across=150 height=80, cone pulley:across=150 height=80, wedding cake, tiered block, stacking ring, stepped cone, winners podium
cakestand | cake stand, cupcake stand:tiers=3, dessert stand, tiered cake stand:tiers=3, fruit stand tiered:tiers=3, wedding cake stand:tiers=3, turntable, lazy susan:height=60, jewellery tree
bell | bell, church bell:across=800, hand bell:across=90, school bell, door bell, cow bell:across=80, dinner bell, ship bell, brass bell, tower bell:across=900, gong
windchime | wind chime, chime, garden chime, mobile, baby mobile, dream catcher
cattree | cat tree, cat tower, scratching post:platforms=1 height=700, cat scratcher:platforms=1 height=700, cat climbing tree, pet tree, cat condo
bowlstand | dog bowl stand, pet bowl stand, dog feeder, raised dog bowl, cat bowl stand, pet feeder stand, bowl stand, dog bowl holder, food bowl stand
umbrellapole | umbrella, parasol, garden umbrella, patio umbrella, beach umbrella, market umbrella, umbrella frame, sunshade umbrella, parachute frame
trampoline | trampoline, kids trampoline:across=1400 height=400, garden trampoline, mini trampoline:across=1000 height=250, rebounder:across=1000 height=250
rim | rim, wheel rim, alloy rim, alloy wheel, car rim, car wheel, steel rim, tyre rim, wheel hub rim, tyre, truck rim:across=570 width=220 bolts=10 bolt_circle=335 centre=220, tire, motorcycle rim:width=70 across=430
chassis | chassis, car chassis, truck chassis, vehicle chassis, chassis frame, ladder chassis, trailer chassis, bus chassis, car frame, vehicle frame
column | column, steel column, post, steel post, pillar, support column, iron pillar, stanchion post, structural column, acrow prop, prop, steel prop, king post, veranda post, building column
birdbath | bird bath, garden bowl on stand, font, baptismal font, water feature, fountain, garden fountain, sundial, sundial stand
wellhead | well, water well, wishing well, well cover, well head, hand dug well, garden well, borehole well
grater | cassava grater, cassava grating machine, grating machine, garri grater, garri grating machine, cassava machine, cassava mill, grater, cassava rasper, potato grater, yam grater, cassava engine, garri machine, cassava processing machine, vegetable grater
sheller | maize sheller, corn sheller, maize shelling machine, corn shelling machine, sheller, shelling machine, maize machine, maize thresher, sorghum thresher, melon sheller, egusi sheller, egusi machine, sunflower sheller, cocoa pod breaker
thresher | rice thresher, thresher, threshing machine, rice threshing machine, beans thresher, wheat thresher, soybean thresher, millet thresher, multi crop thresher, guinea corn thresher, harvester, combine harvester, rice harvester
hammermill | hammer mill, feed grinder, maize grinder, corn grinder, bone crusher, feed hammer mill, grinding hammer mill, limestone grinder, charcoal crusher
nutcracker | palm kernel cracker, kernel cracker, palm nut cracker, nut cracker, nut cracking machine, cashew sheller, cashew nut cracker, walnut cracker, shea nut cracker
chaffcutter | chaff cutter, grass cutter machine, forage cutter, hay cutter, silage chopper, forage chopper, straw cutter, napier grass cutter, fodder cutter, feed chopper, grass chopper
ricehuller | rice huller, rice mill, rice milling machine, rice husker, huller, coffee huller, paddy huller, rice dehusker, rice polisher, coffee pulper, rice processing machine
beanhuller | bean dehuller, beans peeler, bean peeling machine, beans peeling machine, dehuller, moi moi machine, soybean dehuller, locust bean dehuller
wetgrinder | pepper grinder, tomato grinder, pepper grinding machine, wet grinder, pepper machine, blender machine, beans grinder, wet mill, akara machine, industrial blender, food blender, blender, soymilk machine, paste grinder, groundnut butter machine, peanut butter machine, pepper mill
plasticcrusher | plastic crusher, plastic shredder, shredder, bottle crusher, pet crusher, plastic recycling machine, nylon shredder, paper shredder, tyre shredder, rubber shredder, granulator, waste shredder
woodchipper | wood chipper, tree chipper, branch chipper, garden shredder, wood shredder, chipper, leaf shredder, mulcher, wood crusher, coconut husk shredder
glasscrusher | glass crusher, stone crusher, rock crusher, jaw crusher, granite crusher, can crusher, crusher, gravel crusher, gold ore crusher, ore crusher, brick crusher, crushing machine
coconutgrater | coconut grater, coconut grating machine, coconut scraper, cheese grater machine, ginger grater, coconut machine
groundnutsheller | groundnut sheller, groundnut shelling machine, peanut sheller, groundnut machine, groundnut decorticator, bambara nut sheller, peanut machine
digesterbox | palm fruit digester, palm oil digester, palm fruit machine, palm oil mill, palm oil machine, digester screw press, oil palm mill, palm oil extractor, stripper, palm fruit stripper
pulper | fruit pulper, juice extractor, fruit juice machine, juice machine, juicer, mango pulper, tomato pulper, juice extracting machine, orange juicer, pineapple juice machine, tomato paste machine, fruit crusher, fruit washer, ginger juicer, commercial juicer
garrifryer | garri fryer, garri frying machine, garri roaster, automatic garri fryer, frying machine, industrial fryer, chips fryer, chin chin fryer, plantain chips fryer, deep fryer, deep fat fryer, fryer, gari fryer, garri toaster, pepper fryer, garri frying stove
garripan | garri frying pan, garri pan, pan, frying pan, large frying pan, tray pan, roasting pan, drying pan, frying tray, party pan, big pan, wide pan, evaporating pan, salt pan, sugar pan, griddle, flat pan
drumpeeler | cassava peeler, peeler, cassava peeling machine, yam peeler, potato peeler, peeling machine, vegetable washer, root washer, yam washing machine, cassava washer, washing drum, washing machine, potato washer, ginger peeler, carrot washer, tumble washer, rotary washer
expeller | oil expeller, oil press machine, screw oil press, groundnut oil machine, palm kernel oil machine, coconut oil press, soybean oil expeller, oil extraction machine, oil extractor, extruder, pellet extruder, fish feed extruder, plastic extruder, pelletizer, pellet machine, fish feed machine, pellet mill, feed pelletizer, noodle extruder, briquette machine, briquette press, screw extruder
mincer | meat mincer, meat grinder, mincer, mincing machine, sausage machine, sausage filler, meat grinding machine, sausage maker, hand mincer, manual grinder, fish mincer
canecrusher | sugar cane crusher, sugarcane juicer, sugarcane machine, cane crusher, cane juicer, roller mill, three roll mill, plate rolling machine, sheet roller, bending roll, roll bender, pipe bender, plate roller, rolling machine, sugarcane extractor, ironing roller, dough sheeter, dough roller machine, noodle machine, pasta machine, chapati machine
doughmixer | dough mixer, dough machine, dough kneader, bread mixer, cake mixer, planetary mixer, food mixer, bakery mixer, spiral mixer, stand mixer, kneading machine, pounding machine, yam pounder, yam pounding machine, fufu machine, pounded yam machine, egg beater, cream mixer, powder mixer
roaster | nut roaster, groundnut roaster, coffee roaster, cocoa roaster, peanut roaster, roasting machine, groundnut roasting machine, cashew roaster, rotary roaster, drum roaster, popcorn machine, popcorn maker, egusi roaster, maize roaster, chestnut roaster, rotisserie, chicken rotisserie, spit roaster, spit roast
traydryer | cabinet dryer, tray dryer, fruit dryer, pepper dryer, fish drying machine, drying cabinet, vegetable dryer, drying machine, moringa dryer, plantain dryer machine, cassava dryer, hot air dryer, tomato dryer, food dehydrator machine, laboratory dryer, herb dryer, meat dryer, kilishi dryer
plucker | chicken plucker, defeathering machine, plucker, feather plucker, poultry plucker, chicken plucking machine, chicken defeathering machine, turkey plucker, feather remover
winnower | winnower, winnowing machine, grain cleaner, rice cleaner, seed cleaner, destoner, rice destoner, grain destoner, grain blower, cocoa winnower, garri sifter machine, air separator
handsheller | hand maize sheller, hand sheller, manual corn sheller, hand corn sheller, corn stripper, manual maize sheller
jabplanter | jab planter, hand planter, hand seed planter, manual planter, stick planter, maize planter, corn planter, seed jabber
rowplanter | seed planter, planter machine, push planter, seeder, seed drill, row planter, manual seeder, push seeder, seeding machine, fertilizer applicator, fertilizer spreader, garden seeder, hand cultivator, wheel hoe, weeder, push weeder
sprayboom | sprayer boom, spray boom, boom sprayer, field sprayer, tractor sprayer, irrigation boom, sprinkler boom, crop sprayer, sprinkler, irrigation frame, sprayer
milkchurn | milk can, milk churn, milking can, milk bucket, milk container, cream can, honey can, metal churn, bucket with lid, jerry can, oil can, water can, watering can, kettle, tea urn, food flask, jug, pail, metal bucket
mouldtray | mould tray, mold tray, mould, mold, soap mould, soap mold, candle mould, chocolate mould, ice mould, tile mould, casting mould, ice cube tray:length=250 width=120 depth=30 across=6 down=2, muffin tin, cupcake tray, bun tray, divider tray, seedling tray, seed tray, paver mould, compartment tray, cutlery divider, sorting tray, brick mould tray, baking mould, popsicle mould, concrete mould, resin mould
bagstand | bag filling stand, bagging stand, bag holder stand, sack holder, sack stand, bagging machine, bag filler, sack filling stand, bag stand, packaging machine, filling machine, pure water machine, garbage bag stand, bin bag holder, packing machine, weighing stand
eggtray | egg rack trolley, tray rack, bakery tray rack, oven rack, cooling rack, bread trolley, bread rack trolley, bun rack, tray trolley, pan rack trolley, tray stand, lunch tray rack, gastronorm rack, canteen tray rack, baker rack
feedscreen | rotary sifter, trommel, trommel screen, drum screen, rotary screen, rotary sieve, garri sifter, flour sifter, compost screen, gold trommel, sand washer, bingo cage, raffle drum, rotary cage, grain sifter, sifting machine, gravel washer
beater | mill beater, beater, hammer mill beater, hammermill beater, mill hammer, swing hammer, crusher hammer, beater blade, hammer mill hammer
wearplate | wear plate, wear liner, liner plate, chute liner, crusher liner, hopper liner, wear strip, bucket liner, jaw plate
cuttingedge | cutting edge, bucket edge, bucket cutting edge, grader blade, dozer blade edge, loader edge, scraper edge, blade edge, plough edge
`;
