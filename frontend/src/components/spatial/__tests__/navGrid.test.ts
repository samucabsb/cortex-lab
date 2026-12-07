import { describe, expect, it } from "vitest";
import { computeNavPath, isLineClear } from "../domain/navGrid";
import {
  HANDOFF_DESTINATIONS,
  RESEARCHER_SPAWN,
  SCIENTISTS,
  isPointWalkable,
} from "../domain/worldLayout";

describe("navGrid A* pathfinding", () => {
  it("computes obstacle-free paths between all sequential handoff rooms", () => {
    for (const id of ["turing", "ada", "cross", "fitz", "cochrane"] as const) {
      const path = computeNavPath(
        SCIENTISTS[id].homePosition,
        HANDOFF_DESTINATIONS[id]!,
        isPointWalkable
      );
      expect(path, `Expected path for ${id}`).not.toBeNull();
      expect(path!.length).toBeGreaterThan(0);
    }
  });

  it("verifies every segment along a multi-room path stays walkable", () => {
    const path = computeNavPath(
      RESEARCHER_SPAWN,
      SCIENTISTS.rosalind.homePosition,
      isPointWalkable
    );
    expect(path).not.toBeNull();

    let prev = RESEARCHER_SPAWN;
    for (const wp of path!) {
      expect(isPointWalkable(wp.x, wp.z)).toBe(true);
      expect(isLineClear(prev, wp, isPointWalkable)).toBe(true);
      prev = wp;
    }
  });

  it("snaps click inside a desk to the nearest walkable spot around it", () => {
    const path = computeNavPath(
      RESEARCHER_SPAWN,
      { x: 0, z: -3.4 }, // inside HITL desk
      isPointWalkable
    );
    expect(path).not.toBeNull();
    const last = path![path!.length - 1];
    expect(isPointWalkable(last.x, last.z)).toBe(true);
  });
});
