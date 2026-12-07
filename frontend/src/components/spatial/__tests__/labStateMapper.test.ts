import { describe, expect, it } from "vitest";
import type { ReviewSnapshot, ScientistCardInfo, ScientistId } from "@/types";
import { mapLabIntent } from "../domain/labStateMapper";

function makeScientists(
  overrides: Partial<Record<ScientistId, ScientistCardInfo["status"]>> = {}
): Record<ScientistId, ScientistCardInfo> {
  const ids: ScientistId[] = ["turing", "ada", "cross", "fitz", "cochrane", "rosalind"];
  return Object.fromEntries(
    ids.map((id) => [
      id,
      {
        id,
        agentKey: id,
        name: id,
        role: id,
        affiliation: id,
        avatarInitials: id.slice(0, 2).toUpperCase(),
        status: overrides[id] ?? "IDLE",
        lastAction: "",
      },
    ])
  ) as Record<ScientistId, ScientistCardInfo>;
}

describe("mapLabIntent", () => {
  it("reports idle tone when no review is running", () => {
    const intent = mapLabIntent(makeScientists(), null);
    expect(intent.overallTone).toBe("idle");
    expect(intent.prismaCompleted).toBe(false);
    expect(intent.checkpoint).toBeNull();
  });

  it("detects screening HITL pause deterministically", () => {
    const snapshot: ReviewSnapshot = {
      review_id: "rev-1",
      status: "AWAITING_HUMAN",
      hitl: { checkpoint: "screening", message: "Review papers" },
    };
    const intent = mapLabIntent(
      makeScientists({ turing: "COMPLETED", ada: "COMPLETED", cross: "COMPLETED" }),
      snapshot
    );
    expect(intent.overallTone).toBe("alert");
    expect(intent.checkpoint).toBe("screening");
  });

  it("detects completed PRISMA matrix", () => {
    const snapshot: ReviewSnapshot = {
      review_id: "rev-1",
      status: "COMPLETED",
    };
    const intent = mapLabIntent(
      makeScientists({
        turing: "COMPLETED",
        ada: "COMPLETED",
        cross: "COMPLETED",
        fitz: "COMPLETED",
        cochrane: "COMPLETED",
        rosalind: "COMPLETED",
      }),
      snapshot
    );
    expect(intent.overallTone).toBe("done");
    expect(intent.prismaCompleted).toBe(true);
  });
});
