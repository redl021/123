import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECTOR_04_BOUNDS,
  SECTOR_04_ZONES,
  SECTOR_POI_COORDS,
  Sector04State,
} from './Sector04State';

test('Sector04 layout defines 5 zones inside ~5120x3840 world bounds', () => {
  const width = SECTOR_04_BOUNDS.maxX - SECTOR_04_BOUNDS.minX;
  const height = SECTOR_04_BOUNDS.maxY - SECTOR_04_BOUNDS.minY;
  assert.equal(width, 5120);
  assert.equal(height, 3840);
  assert.equal(SECTOR_04_ZONES.length, 5);

  const state = new Sector04State();
  assert.equal(
    state.getZoneAtPosition(SECTOR_POI_COORDS.playerSpawn.x, SECTOR_POI_COORDS.playerSpawn.y),
    'Лесополоса и КПП',
  );
  assert.equal(state.getZoneAtPosition(200, 500), 'Открытый грузовой двор');
  assert.equal(state.getZoneAtPosition(-900, -500), 'Административный корпус');
  assert.equal(state.getZoneAtPosition(900, -500), 'Затопленный ледяной склад');
  assert.equal(state.getZoneAtPosition(0, -100), 'Центральный бункер');
});

test('Sector04 bunker door requires keycard from admin safe and activates siren', () => {
  const state = new Sector04State();

  // Attempt bunker without keycard
  const denied = state.interact(
    SECTOR_POI_COORDS.bunkerDoor.x,
    SECTOR_POI_COORDS.bunkerDoor.y + 20,
  );
  assert.equal(denied.performed, false);
  assert.equal(state.bunkerUnlocked, false);
  assert.equal(state.sirenActive, false);

  // Loot admin safe -> gain keycard & credits
  const safeRes = state.interact(
    SECTOR_POI_COORDS.safeAdmin.x,
    SECTOR_POI_COORDS.safeAdmin.y,
  );
  assert.equal(safeRes.performed, true);
  assert.equal(state.hasKeycard, true);
  assert.equal(state.credits, 650);

  // Now open bunker door
  const opened = state.interact(
    SECTOR_POI_COORDS.bunkerDoor.x,
    SECTOR_POI_COORDS.bunkerDoor.y + 20,
  );
  assert.equal(opened.performed, true);
  assert.equal(state.bunkerUnlocked, true);
  assert.equal(state.sirenActive, true);
});

test('Sector04 generator unlocks north extraction and paid extraction deducts credits', () => {
  const state = new Sector04State();

  const north = state.extractions.find((e) => e.id === 'extract_north_power')!;
  const east = state.extractions.find((e) => e.id === 'extract_east_paid')!;
  assert.equal(north.status, 'locked_power');
  assert.equal(east.status, 'locked_paid');

  // Cannot pay 500 with initial 300 credits
  const cantPay = state.interact(east.x, east.y);
  assert.equal(cantPay.performed, false);

  // Start generator
  const gen = state.interact(
    SECTOR_POI_COORDS.generatorYard.x,
    SECTOR_POI_COORDS.generatorYard.y,
  );
  assert.equal(gen.performed, true);
  assert.equal(north.status, 'open');

  // Add credits via safe and pay east convoy
  state.interact(SECTOR_POI_COORDS.safeAdmin.x, SECTOR_POI_COORDS.safeAdmin.y);
  const paid = state.interact(east.x, east.y);
  assert.equal(paid.performed, true);
  assert.equal(east.status, 'open');
  assert.equal(state.credits, 150);
});

test('Sector04 extraction timer completes only when standing inside open zone', () => {
  const state = new Sector04State();
  const south = state.extractions.find((e) => e.id === 'extract_south_open')!;
  const north = state.extractions.find((e) => e.id === 'extract_north_power')!;

  // Locked north zone does not count down
  state.update(2.0, north.x, north.y);
  assert.equal(state.activeExtractionId, null);
  assert.equal(state.extracted, false);

  // Open south zone starts timer and resets if player exits early
  state.update(2.5, south.x, south.y);
  assert.equal(state.activeExtractionId, south.id);
  assert.equal(state.extractionTimer, 2.5);
  assert.equal(state.extracted, false);

  state.update(0.2, 0, 0);
  assert.equal(state.activeExtractionId, null);
  assert.equal(state.extractionTimer, 0);

  // Complete full duration
  state.update(4.1, south.x, south.y);
  assert.equal(state.extracted, true);
});

test('Sector04 supports interactive doors, room light switches, and loot crates', () => {
  const state = new Sector04State('storm', () => 0.4);
  const door = state.doors[0];
  assert.equal(door.isOpen, false);
  const doorRes = state.interact(door.x, door.y);
  assert.equal(doorRes.performed, true);
  assert.equal(doorRes.kind, 'door');
  assert.equal(door.isOpen, true);

  const sw = state.lightSwitches[1];
  const prevOn = sw.isOn;
  const swRes = state.interact(sw.x, sw.y);
  assert.equal(swRes.performed, true);
  assert.equal(swRes.kind, 'switch');
  assert.equal(sw.isOn, !prevOn);

  const crate = state.lootContainers[0];
  assert.ok(crate.container.items.length >= 2);
  const crateRes = state.interact(crate.x, crate.y);
  assert.equal(crateRes.performed, true);
  assert.equal(crateRes.kind, 'loot_crate');
});

