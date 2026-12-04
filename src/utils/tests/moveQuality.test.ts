import { expect, test } from "vitest";
import type { BestMoves, ScoreValue } from "@/bindings";
import { getMoveQuality } from "../moveQuality";

function cp(value: number): ScoreValue {
    return { type: "cp", value };
}

function engineLines(lines: Array<[cp: number, san: string]>): BestMoves[] {
    return lines.map(([value, san], index) => ({
        nodes: 0,
        depth: 20,
        score: { value: cp(value), wdl: null },
        uciMoves: [],
        sanMoves: [san],
        multipv: index + 1,
        nps: 0,
    }));
}

function classify(overrides: Partial<Parameters<typeof getMoveQuality>[0]> = {}) {
    return getMoveQuality({
        previousScore: cp(0),
        currentScore: cp(0),
        color: "white",
        previousMoves: engineLines([[0, "e4"]]),
        move: "e4",
        ...overrides,
    });
}

test("book moves win over every engine verdict", () => {
    expect(classify({ isBook: true })).toBe("book");
});

test("checkmate is always best", () => {
    expect(classify({ isCheckmate: true })).toBe("best");
});

test("the only legal move is forced", () => {
    expect(classify({ isForced: true, previousScore: null })).toBe("forced");
});

test("checkmate outranks forced when it is the only legal move", () => {
    expect(classify({ isForced: true, isCheckmate: true })).toBe("best");
});

test("missing a previous score yields no quality", () => {
    expect(classify({ previousScore: null })).toBeUndefined();
});

test("the engine's top move is best when alternatives are close", () => {
    expect(
        classify({
            previousScore: cp(200),
            currentScore: cp(200),
            previousMoves: engineLines([
                [200, "e4"],
                [100, "d4"],
            ]),
            move: "e4",
        }),
    ).toBe("best");
});

test("the engine's top move is great when every alternative is much worse", () => {
    expect(
        classify({
            previousScore: cp(200),
            currentScore: cp(200),
            previousMoves: engineLines([
                [200, "e4"],
                [-200, "d4"],
            ]),
            move: "e4",
        }),
    ).toBe("great");
});

test("a sound sacrifice that is nearly best is brilliant", () => {
    expect(
        classify({
            previousScore: cp(200),
            currentScore: cp(200),
            previousMoves: engineLines([
                [200, "e4"],
                [180, "d4"],
            ]),
            move: "e4",
            isSacrifice: true,
        }),
    ).toBe("brilliant");
});

test("a sacrifice from an already completely winning position is not brilliant", () => {
    expect(
        classify({
            previousScore: cp(900),
            currentScore: cp(900),
            previousMoves: engineLines([
                [900, "e4"],
                [880, "d4"],
            ]),
            move: "e4",
            isSacrifice: true,
        }),
    ).toBe("best");
});

test("a promoting sacrifice is not brilliant", () => {
    expect(classify({ isSacrifice: true, isPromotion: true })).toBe("best");
});

test("a winning position that is thrown away is a miss", () => {
    expect(
        classify({
            previousScore: cp(700),
            currentScore: cp(100),
            previousMoves: engineLines([
                [700, "e4"],
                [600, "d4"],
            ]),
            move: "Nf3",
        }),
    ).toBe("miss");
});

test("a smaller winning edge that is thrown away is a miss", () => {
    expect(
        classify({
            previousScore: cp(350),
            currentScore: cp(0),
            previousMoves: engineLines([
                [350, "e4"],
                [300, "d4"],
            ]),
            move: "Nf3",
        }),
    ).toBe("miss");
});

test.each([
    [20, "excellent"],
    [35, "inaccuracy"],
    [70, "inaccuracy"],
    [150, "mistake"],
    [350, "blunder"],
])("a %i centipawn drop is %s", (drop, expected) => {
    expect(
        classify({
            previousScore: cp(0),
            currentScore: cp(-drop),
            previousMoves: engineLines([[0, "e4"]]),
            move: "Nf3",
        }),
    ).toBe(expected);
});
