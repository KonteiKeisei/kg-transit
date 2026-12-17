import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO, KM_PER_PX } from "../scripts/demo-network.mjs";
import { findTrip, normalize } from "../scripts/network.mjs";

globalThis.foundry = {
  applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (base) => base } },
  utils: { randomID: (() => { let n = 0; return () => `ride${++n}`; })() }
};
const { RideController, partyRides } = await import("../scripts/ride.mjs");
const { BoardDialog } = await import("../scripts/board-dialog.mjs");
const { planTrain, stationAt } = await import("../scripts/party-handoff.mjs");

test("the train for a trip: the stations nearest each end, on a line that joins them", () => {
  world();
  // 100 px a grid space of 0.2 km: the demo's scale (0.002 km a pixel).
  const scene = { grid: { size: 100, distance: 0.2, units: "km" }, getFlag: () => DEMO };
  // From beside Northgate (600, 400) to beside Riverside (2300, 1500): the Central line.
  const plan = planTrain(scene, { x: 560, y: 380 }, { x: 2350, y: 1540 });
  assert.equal(plan.originId, "a");
  assert.equal(plan.destinationId, "d");
  assert.equal(plan.originName, "Northgate");
  assert.ok(plan.seconds > 0 && plan.legs.length === 1);
  // A trip across the harbour line changes at Central.
  const change = planTrain(scene, { x: 600, y: 420 }, { x: 3000, y: 2780 });
  assert.equal(change.destinationId, "i");
  assert.equal(change.legs.length, 2);
  // Standing at a station, or nowhere near one.
  assert.equal(stationAt(scene, { x: 1120, y: 790 }), "b");
  assert.equal(stationAt(scene, { x: 5000, y: 300 }), null);
  // An arriving party offers the trains only when it is set down on the station, not near it.
  assert.equal(stationAt(scene, { x: 1300, y: 800 }), "b", "within four grid spaces");
  assert.equal(stationAt(scene, { x: 1300, y: 800 }, 50), null, "but not on it");
  assert.equal(stationAt(scene, { x: 1120, y: 790 }, 50), "b", "on it");
  // No network on a scene: no train.
  assert.equal(planTrain({ grid: scene.grid, getFlag: () => null }, { x: 0, y: 0 }, { x: 10, y: 10 }), null);
});

/** A world with KG Cities (or KG Realms: host) active, two party tokens on a scene, and stored settings. */
function world({ cities = true, host = "kg-cities", api = undefined } = {}) {
  const store = { activeRide: {}, activeRides: {} };
  const updates = [];
  const tokens = new Map([
    ["crew", { id: "crew", actorId: "g1", actor: { type: "group" }, width: 1, height: 1 }],
    ["duo", { id: "duo", actorId: "g2", actor: { type: "group" }, width: 1, height: 1 }]
  ]);
  const scene = {
    id: "city", grid: { size: 100 }, tokens,
    dimensions: { sceneRect: { x: 0, y: 0, width: 8000, height: 4000 } },
    getFlag: () => DEMO,
    updateEmbeddedDocuments: async (type, data) => updates.push(data.map((d) => d._id))
  };
  let controller;
  globalThis.Hooks = { on() {}, callAll() {} };
  globalThis.ChatMessage = { create: async () => {} };
  globalThis.game = {
    modules: { get: (id) => (id === host && cities ? { active: true, api } : null) },
    user: { id: "gm", isGM: true }, users: Object.assign([], { activeGM: { isSelf: true } }),
    actors: { get: () => null },
    paused: false, scenes: { get: () => scene },
    time: { worldTime: 0, advance: async (s) => { game.time.worldTime += s; } },
    socket: { on() {}, emit() {} },
    togglePause() {},
    settings: {
      get: (m, k) => store[k],
      set: async (m, k, v) => { store[k] = v; controller.sync(k === "activeRide" ? { one: v } : { many: v }); }
    }
  };
  controller = new RideController();
  controller.camera = { start() {}, end() {} };
  controller.bounce = { start() {}, stop() {} };
  controller.overlay = { sync() {} };
  return { controller, store, updates, scene };
}

const trip = (from, to) => findTrip(normalize(DEMO), from, to, KM_PER_PX);
const board = (controller, partyTokenId, t) => controller.start({ trip: t, networkName: "Demo", riders: [{ id: partyTokenId, name: partyTokenId }], waived: [], charged: [], showToAll: false, sceneId: "city", tokenIds: [partyTokenId], partyTokenId, label: partyTokenId });

test("without KG Cities, there are no party rides", () => {
  world({ cities: false });
  assert.equal(partyRides(), false);
  world();
  assert.equal(partyRides(), true);
});

test("two parties ride at once, on one clock; one gets off, the other rides on", async () => {
  const originalSetInterval = globalThis.setInterval, originalClearInterval = globalThis.clearInterval;
  let tick;
  globalThis.setInterval = (fn) => { tick = fn; return 1; };
  globalThis.clearInterval = () => {};
  try {
    const { controller, store } = world();
    controller.init();
    const short = trip("a", "b"), long = trip("a", "d");
    assert.ok(short.total < long.total);
    await board(controller, "crew", long);
    await board(controller, "duo", short);
    assert.equal(Object.keys(store.activeRides).length, 2, "both rides stored, one per party");
    assert.deepEqual(store.activeRide, {}, "the single ride stays empty");
    assert.ok(controller.partyRide("crew") && controller.partyRide("duo"));
    // Run the clock past the short ride's end: it gets off, the long one rides on.
    controller.lastTick = performance.now() - (short.total + 1) * 1000;
    await tick();
    assert.equal(controller.partyRide("duo"), null, "the short ride ended");
    assert.ok(controller.partyRide("crew"), "the long ride goes on");
    assert.ok(game.time.worldTime >= short.total, "the shared clock moved");
    assert.ok(controller.timer, "the clock keeps running for the ride still going");
    // An emergency stop ends only its own ride.
    await controller.emergencyStop(controller.partyRide("crew").id);
    assert.deepEqual(store.activeRides, {});
    assert.equal(controller.timer, null);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test("the GM sees the ride of the party token they have selected, and none with none selected", async () => {
  const { controller } = world();
  globalThis.setInterval = () => 1;
  globalThis.canvas = { tokens: { controlled: [] } };
  controller.init();
  await board(controller, "crew", trip("a", "d"));
  await board(controller, "duo", trip("a", "b"));
  const crew = controller.partyRide("crew"), duo = controller.partyRide("duo");
  assert.equal(controller.ride, null, "nothing selected, no ride window");
  canvas.tokens.controlled = [{ document: { id: "duo" } }];
  controller.followSelection();
  assert.equal(controller.ride.id, duo.id, "the selected party's ride");
  canvas.tokens.controlled = [{ document: { id: "duo" } }, { document: { id: "crew" } }];
  controller.followSelection();
  assert.equal(controller.ride.id, crew.id, "the last selected first");
  canvas.tokens.controlled = [];
  controller.followSelection();
  assert.equal(controller.ride, null, "deselected: closed");
  assert.equal(controller.watchable().length, 2, "the GM may still watch every ride from the tabs");
});

test("with KG Realms the GM's ride window stays open without a selection, and follows a riding party picked", async () => {
  // 4.10.0/4.10.1 used KG Cities' rule everywhere: nothing selected, no window. KG Realms has no
  // street view to show instead, so the GM saw no ride at all (4.10.2).
  const { controller } = world({ host: "kg-realms" });
  globalThis.setInterval = () => 1;
  globalThis.canvas = { tokens: { controlled: [] } };
  controller.init();
  await board(controller, "crew", trip("a", "d"));
  assert.ok(controller.ride, "a ride shows with nothing selected");
  const crew = controller.partyRide("crew");
  await board(controller, "duo", trip("a", "b"));
  const duo = controller.partyRide("duo");
  assert.equal(controller.ride.id, crew.id, "a second boarding does not take the window away");
  canvas.tokens.controlled = [{ document: { id: "duo" } }];
  controller.followSelection();
  assert.equal(controller.ride.id, duo.id, "selecting a riding party shows its ride");
  canvas.tokens.controlled = [];
  controller.followSelection();
  assert.equal(controller.ride.id, duo.id, "deselecting keeps it in view");
});

test("the driving GM's camera lets go when the ride ends", async () => {
  // 4.10.2: the GM who runs the rides drops a finished ride before saving, so the camera was
  // never told and stayed on the token (4.10.3).
  for (const host of ["kg-cities", "kg-realms"]) {
    const { controller, store } = world({ host });
    let ended = 0;
    controller.camera = { ride: null, start(r) { this.ride = r; }, end() { ended++; this.ride = null; } };
    globalThis.setInterval = () => 1;
    const token = { id: "crew", controlled: true, document: { id: "crew" } };
    globalThis.canvas = { scene: { id: "city" }, tokens: { controlled: [token], get: () => token } };
    controller.init();
    await board(controller, "crew", trip("a", "d"));
    assert.ok(controller.camera.ride, host);
    const id = controller.partyRide("crew").id;
    controller.rides.delete(id);
    await game.settings.set("kg-transit", "activeRides", {});
    assert.equal(ended, 1, `${host}: the camera ended`);
    assert.equal(controller.camera.ride, null);
    assert.deepEqual(store.activeRides, {});
  }
});

test("without KG Cities a riding party's token stays selected for its players who own it, and is let go at the end", async () => {
  for (const host of ["kg-realms", "kg-cities"]) {
    const { controller } = world({ host });
    globalThis.setInterval = () => 1; globalThis.clearInterval = () => {};
    const token = { id: "crew", isOwner: true, controlled: false, document: { id: "crew" }, control() { this.controlled = true; this.controls++; }, release() { this.controlled = false; this.releases++; }, controls: 0, releases: 0 };
    globalThis.canvas = { scene: { id: "city" }, tokens: { controlled: [], get: (id) => (id === "crew" ? token : null) } };
    controller.init();
    await board(controller, "crew", trip("a", "d"));
    // The players' client: one of the riders is theirs.
    game.user = { id: "p1", isGM: false };
    game.actors = { get: (id) => (id === "crew" ? { testUserPermission: (u, level) => u.id === "p1" && level === "OWNER" } : null) };
    controller.sync();
    if (host === "kg-cities") { assert.equal(token.controls, 0, "KG Cities: the selection is left alone"); continue; }
    assert.equal(token.controlled, true, "selected for the player");
    token.controlled = false;
    controller.holdSelection();
    assert.equal(token.controlled, true, "selected again after clicking away");
    // A player who owns no rider, or not the token, is left alone.
    token.controlled = false;
    game.actors = { get: () => ({ testUserPermission: () => false }) };
    controller.holdSelection();
    assert.equal(token.controlled, false);
    // The ride ends: released.
    game.actors = { get: (id) => (id === "crew" ? { testUserPermission: (u, level) => level === "OWNER" } : null) };
    controller.holdSelection();
    assert.equal(token.controlled, true);
    controller.rides.clear();
    controller.holdSelection();
    assert.equal(token.controlled, false, "released when the ride is over");
  }
});

test("a party boards as a party: its members ride, a party of one as that one, a vehicle stays", async () => {
  world();
  const person = (id, extra = {}) => ({ id, name: id, type: "character", hasPlayerOwner: true, system: { currency: {} }, getFlag: () => null, ...extra });
  const pierre = person("pierre"), dot = person("dot"), car = person("mustang", { type: "vehicle" });
  const crew = { id: "g1", type: "group", system: { members: [{ actor: pierre }, { actor: dot }, { actor: car }], currency: {} } };
  const solo = { id: "g2", type: "group", system: { members: [{ actor: dot }], currency: {} } };
  const at = (id, actor, x) => ({ id, name: id === "crew-token" ? "The Crew" : "Dot", actor, center: { x, y: 400 } });
  const tokens = [at("crew-token", crew, 600), at("solo-token", solo, 7000)];
  game.actors = [pierre, dot, car, crew, solo];
  globalThis.canvas = {
    scene: { grid: { size: 100 }, tokens: [], getFlag: () => DEMO },
    tokens: { placeables: tokens, controlled: [], get: (id) => tokens.find((t) => t.id === id) }
  };
  const ride = { partyRide: () => null };
  const near = new BoardDialog({ originId: "a", layer: {}, ride });
  assert.deepEqual([...near.selected].sort(), ["dot", "pierre"], "the party at the station rides, not its car");
  assert.deepEqual(near.tokenIds, ["crew-token"], "only the party token moves along the line");
  assert.equal(near.title.endsWith("The Crew"), true);
  // The selected party token boards, wherever it stands: a party of one.
  canvas.tokens.controlled = [tokens[1]];
  const one = new BoardDialog({ originId: "a", layer: {}, ride });
  assert.deepEqual([...one.selected], ["dot"]);
  assert.equal(one.party, solo, "its purse can pay");
  // A party already riding cannot board again.
  const busy = new BoardDialog({ originId: "a", layer: {}, ride: { partyRide: () => ({ id: "x" }) } });
  assert.equal(busy.alreadyRiding, true);
});

test("with KG Realms (no KG Cities), the party token at a station boards as a party, its members riding", () => {
  // 4.9.3: party rides keyed on KG Cities only. With KG Realms the Board window looked for
  // characters with their own tokens, found none (they ride inside the party token), and said
  // "No player-owned characters have tokens on this scene".
  const person = (id) => ({ id, name: id, type: "character", hasPlayerOwner: true, system: { currency: {} }, getFlag: () => null });
  const mira = person("mira"), oskar = person("oskar");
  const gambits = { id: "g1", type: "group", system: { members: [{ actor: mira }, { actor: oskar }], currency: {} } };
  const realms = { parties: { members: (group) => (group === gambits ? [mira, oskar] : []) }, settlementTransit: { status: () => ({ schema: 2, trips: {} }) } };
  world({ host: "kg-realms", api: realms });
  assert.equal(partyRides(), true, "KG Realms turns on party rides");
  const tokens = [{ id: "gambits-token", name: "The Gambits", actor: gambits, center: { x: 600, y: 400 } }];
  game.actors = [mira, oskar, gambits];
  globalThis.canvas = { scene: { grid: { size: 100 }, tokens: [], getFlag: () => DEMO }, tokens: { placeables: tokens, controlled: [], get: (id) => tokens.find((t) => t.id === id) } };
  const dialog = new BoardDialog({ originId: "a", layer: {}, ride: { partyRide: () => null } });
  assert.deepEqual([...dialog.selected].sort(), ["mira", "oskar"]);
  assert.deepEqual(dialog.tokenIds, ["gambits-token"]);
  assert.equal(dialog.party, gambits);
});

test("boarding never reads an inactive module's flags, in a KG Cities world or a KG Realms world", () => {
  // 4.10.0 read getFlag("kg-cities") and getFlag("kg-realms") on every member; Foundry throws for a
  // scope that is not active, so Board failed in both worlds. These actors throw the same way.
  for (const host of ["kg-cities", "kg-realms"]) {
    const strict = (id, extra = {}) => ({ id, name: id, type: "character", hasPlayerOwner: true, system: { currency: {} }, flags: {}, ...extra,
      getFlag(scope) { if (scope !== host) throw Error(`Flag scope "${scope}" is not valid or not currently active`); return null; } });
    const ann = strict("ann"), cab = strict("cab", { flags: { "kg-cities": { vehicle: { vehicle: true } } } }), van = strict("van", { type: "vehicle" });
    const crew = { id: "g1", type: "group", system: { members: [{ actor: ann }, { actor: cab }, { actor: van }], currency: {} } };
    world({ host, api: host === "kg-realms" ? { parties: { members: () => [ann, cab, van] } } : undefined });
    const tokens = [{ id: "crew-token", name: "The Crew", actor: crew, center: { x: 600, y: 400 } }];
    game.actors = [ann, cab, van, crew];
    globalThis.canvas = { scene: { grid: { size: 100 }, tokens: [], getFlag: () => DEMO }, tokens: { placeables: tokens, controlled: [], get: (id) => tokens.find((t) => t.id === id) } };
    const dialog = new BoardDialog({ originId: "a", layer: {}, ride: { partyRide: () => null } });
    // KG Cities' vehicle flag counts only where KG Cities runs; a vehicle actor never rides.
    assert.deepEqual([...dialog.selected].sort(), host === "kg-cities" ? ["ann"] : ["ann", "cab"], host);
  }
});

test("member references stored as ids still resolve, and KG Realms trips under way are counted", async () => {
  const { partyMembers, settlementTripsUnderWay } = await import("../scripts/ride.mjs");
  const trips = { g1: { id: "t1", phase: "travelling" }, g2: { id: "t2", phase: "complete" } };
  world({ host: "kg-realms", api: { settlementTransit: { status: () => ({ schema: 2, trips }) } } });
  const dot = { id: "dot", type: "character" };
  game.actors = Object.assign([dot], { get: (id) => (id === "dot" ? dot : null) });
  assert.deepEqual(partyMembers({ type: "group", system: { members: ["Actor.dot", { actor: dot }, null] } }).map((a) => a.id), ["dot", "dot"]);
  assert.equal(settlementTripsUnderWay(), 1, "only the trip still under way");
  trips.g1.phase = "stopped";
  assert.equal(settlementTripsUnderWay(), 0);
});

test("stations(scene): the placed stations with their lines, none when transit is off", async () => {
  const { stations } = await import("../scripts/party-handoff.mjs");
  const on = { getFlag: (m, k) => (k === "enabled" ? true : DEMO) };
  const list = stations(on);
  assert.ok(list.length > 2);
  const central = list.find((s) => s.lines.length > 1);
  assert.ok(central, "a transfer station lists every line through it");
  for (const s of list) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && s.name);
  assert.deepEqual(list.map((s) => s.name), [...list.map((s) => s.name)].sort((a, b) => a.localeCompare(b)));
  assert.deepEqual(stations({ getFlag: () => null }), []);
});
