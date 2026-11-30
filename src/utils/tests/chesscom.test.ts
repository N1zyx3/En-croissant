import { expect, test, vi } from "vitest";

vi.mock("@tauri-apps/plugin-http", () => ({ fetch: vi.fn<() => Promise<Response>>() }));
vi.mock("@tauri-apps/api/app", () => ({
    getVersion: vi.fn<() => Promise<string>>(async () => "0.0.0"),
}));
vi.mock("@/bindings", () => ({ commands: {} }));

import { buildChesscomPgn, getChesscomGameType, parseChesscomGameId } from "../live/chesscom";

const MOVE_LIST =
    "gv5QmCZJft!Tdm6EmuJBuD0KDLELtHLZbqTCegQzHtztktCIqAItvM7MiyZQnvKCjrCvfvQvARYRpxMo";
const TIMESTAMPS =
    "6000,6000,5928,5952,5903,5867,5879,5792,5680,5580,5628,5481,5541,5444,5391,5386,5359,5329,5318,5168,5121,5134,5088,4916,4999,4887,4585,4828,4528,4808,4336,4743,4251,4685,4123,4644,3880,4597,3836,4526";

const HEADERS = {
    Event: "Live Chess",
    Site: "Chess.com",
    Date: "2009.10.30",
    White: "ovalle1111",
    Black: "lukehustler",
    Result: "0-1",
    WhiteElo: "1039",
    BlackElo: "1274",
};

test("parses Chess.com game ids from ids and URLs", () => {
    expect(parseChesscomGameId("12345")).toBe("12345");
    expect(parseChesscomGameId("https://www.chess.com/game/live/12345")).toBe("12345");
    expect(parseChesscomGameId("https://www.chess.com/game/daily/987")).toBe("987");
    expect(parseChesscomGameId("https://www.chess.com/live/game/12345?foo=1")).toBe("12345");
    expect(parseChesscomGameId("https://www.chess.com/game/12345")).toBe("12345");
    expect(parseChesscomGameId("not a game")).toBeNull();
    expect(parseChesscomGameId("")).toBeNull();
});

test("detects the Chess.com game type from the URL", () => {
    expect(getChesscomGameType("https://www.chess.com/game/daily/987")).toBe("daily");
    expect(getChesscomGameType("https://www.chess.com/game/live/12345")).toBe("live");
    expect(getChesscomGameType("12345")).toBe("live");
});

test("builds a PGN with a clock comment for every move", () => {
    const pgn = buildChesscomPgn(
        HEADERS,
        MOVE_LIST,
        TIMESTAMPS.split(",").map((value) => Number.parseFloat(value)),
    );

    expect(pgn).toContain('[White "ovalle1111"]');
    expect(pgn).toContain('[Black "lukehustler"]');
    expect(pgn).toContain("[%clk 0:10:00]");
    expect(pgn.match(/\[%clk /g)).toHaveLength(40);
    expect(pgn.trimEnd().endsWith("0-1")).toBe(true);
});

test("adds a wildcard result when the game is still running", () => {
    const pgn = buildChesscomPgn({ White: "a", Black: "b" }, "gv5Q", [6000, 6000]);

    expect(pgn).toContain('[Result "*"]');
});
