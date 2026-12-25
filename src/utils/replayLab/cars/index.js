// Every vehicle's own car model, as the replay draws it (carModels.js puts each into CUSTOM, and finds a racer's by
// its in-game name): the in-game name, the car's folder code, its style (same shape as a STYLES entry in
// carModels.js), and optionally extras on top of it (none when left out).
// Each is built from simple shapes measured from the car's game mesh (the car-model workbench's measure_draft.py,
// kept outside this repo), with no game data in it: along runs -1 (tail) .. 1 (nose) from the middle of the
// mesh's length, up is meters over the ground. Open tube-frame bars (nudge bars, bull bars) are left off; solid
// bumpers stay.
import { BANDIT } from './bandit.js'
import { BANDIT_RIPPER_V8 } from './bandit-ripper-v8.js'
import { BATTLE_BUS } from './battle-bus.js'
import { BIG_RIG } from './big-rig.js'
import { BLADE } from './blade.js'
import { BOOMER } from './boomer.js'
import { BOOMER_RS } from './boomer-rs.js'
import { BUGGY } from './buggy.js'
import { BUGZILLA } from './bugzilla.js'
import { BULLDOG } from './bulldog.js'
import { BULLET } from './bullet.js'
import { BUMPER_CAR } from './bumper-car.js'
import { CARDINAL } from './cardinal.js'
import { DOMINATOR } from './dominator.js'
import { DOOM_RIG } from './doom-rig.js'
import { DOUBLE_DECKER } from './double-decker.js'
import { DRAGSLAYER } from './dragslayer.js'
import { EAGLE_R } from './eagle-r.js'
import { EL_MATADOR } from './el-matador.js'
import { FIREFLY } from './firefly.js'
import { GATECRASHER } from './gatecrasher.js'
import { GORBIE } from './gorbie.js'
import { GRAND_DUKE } from './grand-duke.js'
import { GREMLIN } from './gremlin.js'
import { HAMMERHEAD } from './hammerhead.js'
import { HAMMERHEAD_RS } from './hammerhead-rs.js'
import { HARVESTER } from './harvester.js'
import { HEARSE } from './hearse.js'
import { HELLVESTER } from './hellvester.js'
import { HONEY_POT } from './honey-pot.js'
import { HORNET } from './hornet.js'
import { HOTBOMB } from './hotbomb.js'
import { HOTSHOT } from './hotshot.js'
import { HUNTER_PANTHER } from './hunter-panther.js'
import { KILLERBEE } from './killerbee.js'
import { KILLERBEE_S } from './killerbee-s.js'
import { KILLERPIG } from './killerpig.js'
import { LAWN_MOWER } from './lawn-mower.js'
import { LIMO } from './limo.js'
import { LITTLE_THRASHER } from './little-thrasher.js'
import { MOTORHOME } from './motorhome.js'
import { MUDDIGGER } from './muddigger.js'
import { NEXUS_RX } from './nexus-rx.js'
import { OUTLAW } from './outlaw.js'
import { PANTHER_RS } from './panther-rs.js'
import { POCKET_ROCKET } from './pocket-rocket.js'
import { RAMMER } from './rammer.js'
import { RAMMER_RS } from './rammer-rs.js'
import { RAVEN } from './raven.js'
import { RAZOR } from './razor.js'
import { REBELRAT } from './rebelrat.js'
import { ROADSLAYER } from './roadslayer.js'
import { ROADSLAYER_GT } from './roadslayer-gt.js'
import { ROADCUTTER } from './roadcutter.js'
import { ROCKET } from './rocket.js'
import { ROCKET_RX } from './rocket-rx.js'
import { SANDSTORM } from './sandstorm.js'
import { SCHOOL_BUS } from './school-bus.js'
import { SOFA_CAR } from './sofa-car.js'
import { SPEEDBIRD } from './speedbird.js'
import { SPEEDBIRD_GT } from './speedbird-gt.js'
import { SPEEDEMON } from './speedemon.js'
import { SPEEDIE } from './speedie.js'
import { STARBEAST } from './starbeast.js'
import { STARBEAST_SS } from './starbeast-ss.js'
import { STELLAR } from './stellar.js'
import { STEP_VAN } from './step-van.js'
import { STOCK_CAR } from './stock-car.js'
import { SUNRISE_SUPER } from './sunrise-super.js'
import { SUPER_VENOM } from './super-venom.js'
import { SUPERVAN } from './supervan.js'
import { SWEEPER } from './sweeper.js'
import { TRISTAR } from './tristar.js'
import { TROOPER } from './trooper.js'
import { TROPHY_RUNNER } from './trophy-runner.js'
import { VANDAL } from './vandal.js'
import { WARDIGGER } from './wardigger.js'
import { WARWAGON } from './warwagon.js'
import { WILDKING } from './wildking.js'
import { WINGMAN } from './wingman.js'
import { VENOM } from './venom.js'
import { RAIDEN } from './raiden-rs.js'

export const DRAFTS = [
  { name: 'Bandit', code: '23_american', style: BANDIT },
  { name: 'Bandit Ripper V8', code: '23_american_01', style: BANDIT_RIPPER_V8 },
  { name: 'Battle Bus', code: 'battlebus', style: BATTLE_BUS, extras: [] },   // the plow is built in
  { name: 'Big Rig', code: 'bigrig', style: BIG_RIG, extras: [] },
  { name: 'Blade', code: '45_american', style: BLADE, extras: [] },   // its 'stripe' floats over the sloping bonnet
  { name: 'Boomer', code: '07_european_01', style: BOOMER },
  { name: 'Boomer RS', code: '07_european', style: BOOMER_RS, extras: [] },   // arches built in; bull bar left off
  { name: 'Buggy', code: '12_european', style: BUGGY },
  { name: 'Bugzilla', code: '12_monster_buggy', style: BUGZILLA, extras: [] },
  { name: 'Bulldog', code: '11_european', style: BULLDOG, extras: [] },
  { name: 'Bullet', code: '39_american', style: BULLET, extras: [] },
  { name: 'Bumper Car', code: 'bumper_car', style: BUMPER_CAR },
  { name: 'Cardinal', code: '40_american', style: CARDINAL, extras: [] },
  { name: 'Dominator', code: '21_european', style: DOMINATOR, extras: [] },
  { name: 'Doom Rig', code: 'bigrig_mini', style: DOOM_RIG, extras: [] },
  { name: 'Double Decker', code: 'doubledecker', style: DOUBLE_DECKER, extras: [] },
  { name: 'DragSlayer', code: '06_drag_car', style: DRAGSLAYER, extras: [] },
  { name: 'Eagle R', code: 'eagle_r', style: EAGLE_R, extras: [] },
  { name: 'El Matador', code: '10_american', style: EL_MATADOR, extras: [] },
  { name: 'Firefly', code: '20_european', style: FIREFLY, extras: [] },
  { name: 'Gatecrasher', code: '14_american', style: GATECRASHER, extras: [] },
  { name: 'Gorbie', code: '46_european', style: GORBIE, extras: [] },   // its roof spoiler is built in
  { name: 'Grand Duke', code: '34_american', style: GRAND_DUKE, extras: [] },
  { name: 'Gremlin', code: '04_european', style: GREMLIN, extras: [] },
  { name: 'Hammerhead', code: '16_european', style: HAMMERHEAD, extras: [] },
  { name: 'Hammerhead RS', code: '16_race_car', style: HAMMERHEAD_RS, extras: [] },
  { name: 'Harvester', code: 'harvester', style: HARVESTER },
  { name: 'Hearse', code: '38_european', style: HEARSE, extras: [] },
  { name: 'Hellvester', code: 'harvester_super', style: HELLVESTER, extras: [] },
  { name: 'Honey Pot', code: 'toilet_car', style: HONEY_POT },
  { name: 'Hornet', code: '28_european', style: HORNET },
  { name: 'HotBomb', code: '19_race_car', style: HOTBOMB },
  { name: 'Hotshot', code: '19_american', style: HOTSHOT, extras: [] },
  { name: 'Hunter Panther', code: '15_race_car', style: HUNTER_PANTHER, extras: [] },
  { name: 'KillerBee', code: '02_european_01', style: KILLERBEE, extras: [] },
  { name: 'KillerBee S', code: '02_european', style: KILLERBEE_S, extras: [] },
  { name: 'KillerPig', code: '02_pig_car', style: KILLERPIG, extras: [] },
  { name: 'Lawn Mower', code: 'lawnmower', style: LAWN_MOWER },
  { name: 'Limo', code: '27_american', style: LIMO, extras: [] },
  { name: 'Little Thrasher', code: '35_american', style: LITTLE_THRASHER, extras: [] },
  { name: 'Motorhome', code: 'motorhome', style: MOTORHOME },
  { name: 'MudDigger', code: '25_american', style: MUDDIGGER, extras: [] },
  { name: 'Nexus RX', code: '17_asian', style: NEXUS_RX, extras: [] },
  { name: 'Outlaw', code: '30_american', style: OUTLAW },
  { name: 'Panther RS', code: '15_european', style: PANTHER_RS, extras: [] },
  { name: 'Pocket Rocket', code: '22_toy_car', style: POCKET_ROCKET },
  { name: 'Rammer', code: '03_american_01', style: RAMMER, extras: [] },
  { name: 'Rammer RS', code: '03_american', style: RAMMER_RS, extras: [] },
  { name: 'Raven', code: '44_american', style: RAVEN, extras: [] },
  { name: 'Razor', code: '41_asian', style: RAZOR, extras: [] },
  { name: 'Rebelrat', code: '33_american', style: REBELRAT, extras: [] },
  { name: 'RoadSlayer', code: '06_american_01', style: ROADSLAYER, extras: [] },
  { name: 'RoadSlayer GT', code: '06_american', style: ROADSLAYER_GT, extras: [] },
  { name: 'Roadcutter', code: '09_american', style: ROADCUTTER, extras: [] },
  { name: 'Rocket', code: '18_american', style: ROCKET, extras: [] },
  { name: 'Rocket RX', code: '18_race_car', style: ROCKET_RX, extras: [] },
  { name: 'Sandstorm', code: 'buggy', style: SANDSTORM },
  { name: 'School Bus', code: 'schoolbus', style: SCHOOL_BUS },
  { name: 'Sofa Car', code: 'sofa_car', style: SOFA_CAR },
  { name: 'Speedbird', code: '01_american', style: SPEEDBIRD, extras: [] },
  { name: 'Speedbird GT', code: '01_race_car', style: SPEEDBIRD_GT },
  { name: 'Speedemon', code: '22_asian', style: SPEEDEMON, extras: [] },
  { name: 'Speedie', code: '43_european', style: SPEEDIE, extras: [] },
  { name: 'Starbeast', code: '05_american', style: STARBEAST, extras: [] },
  { name: 'Starbeast SS', code: '05_american_race_car', style: STARBEAST_SS, extras: [] },
  { name: 'Stellar', code: '42_european', style: STELLAR, extras: [] },
  { name: 'Step Van', code: 'ice_cream_truck', style: STEP_VAN },
  { name: 'Stock Car', code: 'stock_car', style: STOCK_CAR },
  { name: 'Sunrise Super', code: '13_asian', style: SUNRISE_SUPER, extras: [] },
  { name: 'Super Venom', code: '26_race_car', style: SUPER_VENOM, extras: [] },
  { name: 'Supervan', code: 'supervan', style: SUPERVAN, extras: [] },
  { name: 'Sweeper', code: '37_european', style: SWEEPER, extras: [] },
  { name: 'Tristar', code: '08_asian', style: TRISTAR, extras: [] },
  { name: 'Trooper', code: '47_american', style: TROOPER },
  { name: 'Trophy Runner', code: '48_asian', style: TROPHY_RUNNER },
  { name: 'Vandal', code: '32_american', style: VANDAL, extras: [] },
  { name: 'WarDigger', code: '25_military_pickup', style: WARDIGGER, extras: [] },
  { name: 'Warwagon', code: '24_american', style: WARWAGON, extras: [] },
  { name: 'Wildking', code: '36_american', style: WILDKING, extras: [] },
  { name: 'Wingman', code: '29_american', style: WINGMAN, extras: [] },
  { name: 'Venom', code: '26_american', style: VENOM, extras: [] },
  { name: 'Raiden RS', code: '31_asian', style: RAIDEN, extras: [] },   // spoiler and splitter are built in
]
