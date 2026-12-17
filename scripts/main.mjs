import { registerAirports } from "./airports.mjs";
import { BoardDialog } from "./board-dialog.mjs";
import { FlightController } from "./flight.mjs";
import { FlightDialog } from "./flight-dialog.mjs";
import { CARS } from "./catalog.mjs";
import { applyCityPreset, autoSetupCity, cityPreset, sceneCity, traceOnce } from "./city-setup.mjs";
import { FLAGS, MODULE_ID, SETTINGS, cornerSpot, saveNetwork, sceneEnabled } from "./config.mjs";
import { starterNetwork } from "./demo-network.mjs";
import { NetworkEditor } from "./editor.mjs";
import { RideController, partyRides } from "./ride.mjs";
import { installHandoff, openBoard, planTrain, stationAt, stations } from "./party-handoff.mjs";
import { StationLayer } from "./station-layer.mjs";
import { DEFAULT_THEME, THEMES } from "./themes.mjs";

const layer = new StationLayer();
const ride = new RideController();
const flights = new FlightController();
let editor = null;
/** Shown in the browser console, to tell which build a server is running. */
const BUILD = "2026-11-11 dollars";

Hooks.once("init", () => {
  console.info(`${MODULE_ID} | ${game.modules.get(MODULE_ID)?.version} (build ${BUILD})`);
  const register = (key, data) => game.settings.register(MODULE_ID, key, data);
  register(SETTINGS.theme, {
    name: "Default theme",
    hint: "How stations, tunnels and scenery look everywhere, unless a scene, line or stop picks its own theme in the network editor.",
    scope: "world", config: true, type: String, default: DEFAULT_THEME,
    choices: Object.fromEntries(Object.entries(THEMES).map(([key, t]) => [key, `${t.label}: ${t.hint}`])),
    onChange: () => {
      layer.draw();
      if (editor?.rendered) editor.render();
    }
  });
  register(SETTINGS.dwell, {
    name: "Default stop dwell (seconds)",
    hint: "Seconds spent at intermediate stops. A stop overrides its scene, which overrides this value. Leave blank for train-type defaults: Metro 30, light rail 25, tram 20, express 40, steam 60. Zero means no dwell. Transfers still allow time to change trains.",
    scope: "world", config: true, type: String, default: "",
    onChange: () => { if (editor?.rendered) editor.render(); }
  });
  register(SETTINGS.cityAuto, {
    name: "Set up city networks",
    hint: "On a KG Cities scene, set up that city's real rail network as it stood in the scene's era (1980s or today) the first time the scene is viewed.",
    scope: "world", config: true, type: Boolean, default: true
  });
  for (const car of Object.values(CARS)) {
    register(car.soundSetting, {
      name: `${car.label}: ride sound`, hint: "Loops through the ride in this car, fading in and out. Leave empty for silence.",
      scope: "world", config: true, type: String, filePicker: "audio", default: ""
    });
    register(car.interiorSetting, {
      name: `${car.label}: interior image`,
      hint: "Optional. Your own car interior, with transparent windows. Leave empty for the built-in art.",
      scope: "world", config: true, type: String, filePicker: "image", default: ""
    });
  }
  register(SETTINGS.loopVolume, {
    name: "Ride sound volume", scope: "client", config: true, type: Number, default: 0.8,
    range: { min: 0, max: 1, step: 0.05 }
  });
  register(SETTINGS.terminalVolume, {
    name: "Terminal ambiance volume",
    hint: "The airport terminal heard around the party while their flight is on the ground (check-in, boarding, taxiing, baggage claim).",
    scope: "client", config: true, type: Number, default: 0.5,
    range: { min: 0, max: 1, step: 0.05 },
    onChange: () => flights.show.refreshSound()
  });
  register(SETTINGS.iconSize, {
    name: "Station icon size", hint: "On-screen size of the station icons, in pixels.",
    scope: "client", config: true, type: Number, default: 26, range: { min: 14, max: 48, step: 2 },
    onChange: () => layer.rescale()
  });
  register(SETTINGS.showToAll, { scope: "world", config: false, type: Boolean, default: false });
  register(SETTINGS.activeRide, {
    scope: "world", config: false, type: Object, default: {},
    onChange: (value) => ride.sync({ one: value })
  });
  // With KG Cities: one ride per party, by ride id (unused without it).
  register(SETTINGS.activeRides, {
    scope: "world", config: false, type: Object, default: {},
    onChange: (value) => ride.sync({ many: value })
  });

  register(SETTINGS.dollarRate, {
    name: "Money: copper per dollar",
    hint: "With KG Cities only (without it, prices show in coins): every price, fare and purse is shown in dollars. Payments still come out of the sheets' coins at this rate. 1000 makes a dollar one platinum piece; a coast-to-coast coach ticket of 1986 ($321) is then 321 pp.",
    scope: "world", config: true, type: Number, default: 1000, range: { min: 10, max: 10000, step: 10 }
  });
  register(SETTINGS.liveryFolder, {
    name: "Plane liveries folder",
    hint: "Optional. A folder of your own airline liveries, side views nose to the left on a transparent background, named <airline>-<plane>.webp or .png (for example united-dc10.webp, twa-l1011.png). A flight uses its airline's livery when the folder has one, otherwise the white plane with its tail painted.",
    scope: "world", config: true, type: String, filePicker: "folder", default: ""
  });
  register(SETTINGS.taxiBriefing, {
    name: "Flights: captain's word at taxi",
    hint: "Optional. Your own announcement, played in the cabin from the start of taxiing out (the taxi sounds lower under it). Leave empty for the built-in one.",
    scope: "world", config: true, type: String, filePicker: "audio", default: ""
  });
  register(SETTINGS.landingBriefing, {
    name: "Flights: captain's word before landing",
    hint: "Optional. Your own announcement, played in the cabin from the start of the descent to landing, on into the rollout. Leave empty for the built-in one.",
    scope: "world", config: true, type: String, filePicker: "audio", default: ""
  });
  register(SETTINGS.activeFlight, {
    scope: "world", config: false, type: Object, default: {},
    onChange: (value) => flights.onChanged(value)
  });

  layer.onBoard = (originId) => {
    // On its own, one ride at a time; with KG Cities, each party rides on its own (the board
    // dialog refuses a party that is already riding).
    if (ride.rides.size && !partyRides()) return ui.notifications.warn("A ride is already under way.");
    new BoardDialog({ originId, layer, ride }).render({ force: true });
  };
});

Hooks.once("ready", () => {
  ride.init();
  flights.init();
  registerAirports();
  game.modules.get(MODULE_ID).api = {
    ride, flights, layer, openEditor, sceneCity, cityPreset, applyCityPreset,
    // With KG Cities (party rides): the train for a trip across the map, the station a point is
    // at, and the Board window for a party with its destination chosen (the GM in charge).
    planTrain: (scene, from, to) => (partyRides() ? planTrain(scene, from, to) : null),
    stationAt: (scene, point) => stationAt(scene, point),
    /** The scene's placed stations with their lines (4.10, for KG Realms' settlement travel). */
    stations: (scene = canvas.scene) => stations(scene),
    board: ({ scene = canvas.scene, originId, partyTokenId, destinationId } = {}) => partyRides() && openBoard({ layer, ride, scene, originId, partyTokenId, destinationId }),
    /** A ride or a flight is moving the world's clock (KG Cities' trips follow it meanwhile). */
    drivingClock: () => ride.rides.size > 0 || !!flights.flight,
    /** Where the ride window sits ({ right, bottom } px): KG Cities' street views open in the same spot. */
    cornerSpot: (gap, width) => cornerSpot(gap, width)
  };
  installHandoff({ layer, ride });
  // With KG Cities: the GM's ride window shows the ride of the party token they have selected,
  // and nothing when none of theirs is on a train (players always see their own party's).
  Hooks.on("controlToken", (token, controlled) => {
    if (!game.user.isGM || !partyRides()) return;
    if (controlled) ride.picked(token.document?.id ?? token.id);
    requestAnimationFrame(() => ride.followSelection());
  });
  if (!globalThis.CALENDARIA) ui.notifications.warn("KG Transit needs Calendaria for its clock and weather.");
});

/**
 * Turn transit on for the scene (if it isn't yet) and open its network editor. A scene that
 * has never had a network starts with its city's real network (KG Cities scenes), or else the
 * sample one, its stops ready to place.
 */
async function openEditor(scene = canvas.scene) {
  if (!scene) return;
  if (scene.getFlag(MODULE_ID, FLAGS.network) === undefined) {
    const preset = await cityPreset(scene);
    if (preset) await applyCityPreset(scene, preset);
    else await saveNetwork(scene, starterNetwork());
  }
  if (!sceneEnabled(scene)) await scene.setFlag(MODULE_ID, FLAGS.enabled, true);
  if (editor?.rendered && editor.scene === scene) return editor.bringToFront();
  editor?.close();
  editor = new NetworkEditor({ scene, layer });
  editor.render({ force: true });
}

Hooks.on("canvasReady", async () => {
  layer.draw();
  // A riding party's token stays selected for its players (4.10.3): on this scene too.
  ride.holdSelection();
  // A city scene seen for the first time gets its city's network (and draws again with it).
  if (await autoSetupCity(canvas.scene)) layer.draw();
  // A city network from before its lines followed the track gets traced, once.
  else await traceOnce(canvas.scene);
});
// An airport double-clicked on a KG Cities map (the GM): book a flight from it. KG Cities
// reports every click; two on the same airport within the double-click time are a double click.
const AIRPORT_DOUBLE_CLICK_MS = 350;
let airportClick = { id: null, at: 0 };
Hooks.on("kgCities.airport", ({ airport, scene }) => {
  if (!game.user.isGM) return;
  const now = Date.now();
  const id = airport?.iata ?? airport?.id;
  const double = airportClick.id === id && now - airportClick.at < AIRPORT_DOUBLE_CLICK_MS;
  airportClick = double ? { id: null, at: 0 } : { id, at: now };
  if (!double) return;
  if (flights.flight) return ui.notifications.warn("A flight is already in the air.");
  // A flight drives the clock itself: not while a train ride does too.
  if (ride.rides.size) return ui.notifications.warn("A ride is under way.");
  new FlightDialog({ airport, scene, flights }).render({ force: true });
});

Hooks.on("canvasTearDown", () => {
  editor?.close();
  layer.destroy();
});
Hooks.on("canvasPan", () => layer.rescale());
Hooks.on("updateScene", (scene, changes) => {
  // A new grid scale changes the editor's scale warning and its estimated minutes.
  if (editor?.rendered && editor.scene === scene && "grid" in changes) editor.render();
  if (scene !== canvas.scene) return;
  if (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`) || foundry.utils.hasProperty(changes, `flags.-=${MODULE_ID}`)) layer.draw();
});

// One control in the Journal Notes tools: turns transit on for the scene and opens the editor.
Hooks.on("getSceneControlButtons", (controls) => {
  const notes = controls.notes;
  if (!notes || !game.user.isGM) return;
  notes.tools.kgTransit = {
    name: "kgTransit",
    title: "Transit network",
    icon: "fa-solid fa-train-subway",
    order: 100,
    button: true,
    onChange: () => openEditor()
  };
});
