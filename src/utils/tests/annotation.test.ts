import { expect, test } from "vitest";
import {
    type Annotation,
    getPrimaryAnnotation,
    sortAnnotations,
    withBasicAnnotation,
} from "../annotation";

test("sorts annotations by display priority", () => {
    expect(sortAnnotations(["?", "+-", "N"])).toEqual(["?", "+-", "N"]);
    expect(sortAnnotations(["-+", "=", "+-", "±"])).toEqual(["+-", "±", "=", "-+"]);
});

test("keeps every distinct annotation and drops exact duplicates", () => {
    expect(sortAnnotations(["!", "!!", "?!", "??"])).toEqual(["!!", "!", "?!", "??"]);
    expect(sortAnnotations(["!", "+-", "N", "N", "+-"])).toEqual(["!", "+-", "N"]);
});

test("returns the highest-ranked annotation regardless of input order", () => {
    expect(getPrimaryAnnotation(["??", "+-", "!?"])).toBe("!?");
    expect(getPrimaryAnnotation(["N", "?", "!!"])).toBe("!!");
    expect(getPrimaryAnnotation([])).toBe("");
});

test("adding a lower-ranked move quality never replaces a higher one", () => {
    expect(withBasicAnnotation(["!!"], "!")).toEqual(["!!"]);
    expect(withBasicAnnotation(["!"], "!?")).toEqual(["!?"]);
});

test("annotation order covers every annotation", () => {
    const all: Annotation[] = [
        "!!",
        "‼",
        "!",
        "!?",
        "?!",
        "?",
        "??",
        "+-",
        "±",
        "⩲",
        "=",
        "∞",
        "⩱",
        "∓",
        "-+",
        "N",
        "↑↑",
        "↑",
        "→",
        "⇆",
        "=∞",
        "⊕",
        "∆",
        "□",
        "⨀",
        "⊗",
    ];

    expect(sortAnnotations(all)).toHaveLength(all.length);
});
