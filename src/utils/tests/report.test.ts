import { expect, test } from "vitest";
import type { Engine } from "../engines";
import { getLocalEngines, selectReportEngine } from "../report";

const localEngines: Engine[] = [
    {
        type: "local",
        id: "stockfish",
        name: "Stockfish",
        version: "17",
        path: "/engines/stockfish",
    },
    {
        type: "local",
        id: "lc0",
        name: "Leela Chess Zero",
        version: "0.31",
        path: "/engines/lc0",
    },
];

const remoteEngine: Engine = {
    type: "lichess",
    id: "lichess",
    name: "Lichess Cloud",
    url: "https://lichess.org/api/cloud-eval",
};

test("getLocalEngines keeps only local engines", () => {
    expect(getLocalEngines([...localEngines, remoteEngine]).map((engine) => engine.id)).toEqual([
        "stockfish",
        "lc0",
    ]);
    expect(getLocalEngines(undefined)).toEqual([]);
});

test("selectReportEngine uses the preferred engine when available", () => {
    expect(selectReportEngine([...localEngines, remoteEngine], "lc0")?.id).toBe("lc0");
});

test("selectReportEngine falls back to the first local engine", () => {
    expect(selectReportEngine(localEngines, "")?.id).toBe("stockfish");
    expect(selectReportEngine(localEngines, "missing")?.id).toBe("stockfish");
    expect(selectReportEngine([remoteEngine], "lichess")).toBeUndefined();
});
