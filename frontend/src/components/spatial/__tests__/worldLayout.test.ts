import { describe, expect, it } from "vitest";
import {
  HANDOFF_DESTINATIONS,
  INTERACTION_STATIONS,
  RESEARCHER_SPAWN,
  SCIENTISTS,
  SCIENTIST_ORDER,
  findNearestStation,
  isPointWalkable,
  roomAt,
} from "../domain/worldLayout";

describe("worldLayout", () => {
  it("places researcher spawn and all scientist home positions on walkable coordinates", () => {
    expect(isPointWalkable(RESEARCHER_SPAWN.x, RESEARCHER_SPAWN.z)).toBe(true);
    for (const id of SCIENTIST_ORDER) {
      const s = SCIENTISTS[id];
      expect(isPointWalkable(s.homePosition.x, s.homePosition.z)).toBe(true);
      expect(roomAt(s.homePosition)).toBe(s.room);
    }
  });

  it("places every handoff destination and interaction station on walkable floor", () => {
    for (const id of SCIENTIST_ORDER) {
      const dest = HANDOFF_DESTINATIONS[id];
      if (dest) {
        expect(isPointWalkable(dest.x, dest.z)).toBe(true);
      }
    }
    for (const station of INTERACTION_STATIONS) {
      expect(isPointWalkable(station.position.x, station.position.z)).toBe(true);
      expect(findNearestStation(station.position)?.id).toBe(station.id);
    }
  });

  it("blocks coordinates inside desks, server rack, and world exterior", () => {
    // Center of Dr. Turing's desk
    expect(isPointWalkable(SCIENTISTS.turing.deskPosition.x, SCIENTISTS.turing.deskPosition.z)).toBe(false);
    // Center of HITL Hub desk
    expect(isPointWalkable(0, -3.4)).toBe(false);
    // Out of bounds
    expect(isPointWalkable(-25, 0)).toBe(false);
    expect(isPointWalkable(0, 12)).toBe(false);
  });
});
