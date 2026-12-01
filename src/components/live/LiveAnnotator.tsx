import { isNormal, makeUci } from "chessops";
import { useAtom, useAtomValue } from "jotai";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { BestMoves } from "@/bindings";
import { engineMovesFamily, enginesAtom, tabEngineSettingsFamily } from "@/state/atoms";
import { isBasicAnnotation } from "@/utils/annotation";
import type { Engine } from "@/utils/engines";
import { getMoveQuality } from "@/utils/moveQuality";
import { getOpeningName } from "@/utils/openings";
import type { Tab } from "@/utils/tabs";
import type { TreeNode } from "@/utils/treeReducer";
import { TreeStateContext } from "../common/TreeStateContext";

type MainlineEntry = { node: TreeNode; path: number[]; uci: string };

function getMainline(root: TreeNode): MainlineEntry[] {
  const entries: MainlineEntry[] = [];
  let node = root;
  const path: number[] = [];
  while (node.children.length > 0) {
    node = node.children[0];
    path.push(0);
    if (node.move) {
      entries.push({ node, path: [...path], uci: makeUci(node.move) });
    }
  }
  return entries;
}

/**
 * Publishes the best-move lines of one engine, but only while the engine is
 * enabled for this tab. Keeping this in a child component lets LiveAnnotator
 * read an arbitrary number of engine atoms without breaking the rules of hooks.
 */
function EngineLines({
  tab,
  engine,
  onChange,
}: {
  tab: string;
  engine: Engine;
  onChange: (engineId: string, lines: Map<string, BestMoves[]> | null) => void;
}) {
  const lines = useAtomValue(engineMovesFamily({ tab, engine: engine.id }));
  const [settings] = useAtom(
    tabEngineSettingsFamily({
      tab,
      engineId: engine.id,
      defaultSettings: engine.settings ?? undefined,
      defaultGo: engine.go ?? undefined,
    }),
  );

  useEffect(() => {
    onChange(engine.id, settings.enabled ? lines : null);
  }, [engine.id, lines, settings.enabled, onChange]);

  return null;
}

function LiveAnnotator({ tab }: { tab: Tab }) {
  const store = useContext(TreeStateContext)!;
  const engines = useAtomValue(enginesAtom) ?? [];
  const root = useStore(store, (s) => s.root);
  const setMoveQuality = useStore(store, (s) => s.setMoveQuality);

  const linesRef = useRef(new Map<string, Map<string, BestMoves[]>>());
  const [linesVersion, setLinesVersion] = useState(0);
  const baselineRef = useRef<number | null>(null);
  const processedRef = useRef(new Set<TreeNode>());

  const handleLines = useCallback((engineId: string, lines: Map<string, BestMoves[]> | null) => {
    const current = linesRef.current.get(engineId) ?? null;
    if (current === lines) return;
    if (lines) {
      linesRef.current.set(engineId, lines);
    } else {
      linesRef.current.delete(engineId);
    }
    setLinesVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    const entries = getMainline(store.getState().root);

    // Moves that were already in the PGN when the tab opened are not annotated.
    if (baselineRef.current === null) {
      baselineRef.current = entries.length;
      return;
    }
    // A refreshed TV game can be shorter than the previous one.
    if (entries.length < baselineRef.current) {
      baselineRef.current = entries.length;
    }

    for (let ply = baselineRef.current + 1; ply <= entries.length; ply++) {
      const entry = entries[ply - 1];
      if (processedRef.current.has(entry.node)) continue;

      // Keep annotations that came with the PGN (e.g. broadcast feeds).
      if (entry.node.annotations.some(isBasicAnnotation)) {
        processedRef.current.add(entry.node);
        continue;
      }

      const previousNode = ply === 1 ? store.getState().root : entries[ply - 2].node;
      const previousMoves = entries.slice(0, ply - 1).map((item) => item.uci);
      const previousKey = `${previousNode.fen}:${previousMoves.join(",")}`;

      let previousLines: BestMoves[] | undefined;
      for (const engineLines of linesRef.current.values()) {
        const candidate = engineLines.get(previousKey);
        if (candidate && candidate.length > 0) {
          previousLines = candidate;
          break;
        }
      }
      if (!previousLines) continue;

      const moves = entries.slice(0, ply).map((item) => item.uci);
      let nextScore = entry.node.score?.value;
      if (!nextScore) {
        const nextKey = `${entry.node.fen}:${moves.join(",")}`;
        for (const engineLines of linesRef.current.values()) {
          const candidate = engineLines.get(nextKey);
          if (candidate && candidate.length > 0) {
            nextScore = candidate[0].score.value;
            break;
          }
        }
      }
      if (!nextScore) continue;

      const color = entry.node.halfMoves % 2 === 1 ? "white" : "black";
      const quality = getMoveQuality({
        previousScore: previousLines[0].score.value,
        currentScore: nextScore,
        color,
        previousMoves: previousLines,
        move: entry.node.san,
        isBook: !!getOpeningName(entry.node.fen),
        isCheckmate: !!entry.node.san?.includes("#"),
        isPromotion: !!entry.node.move && isNormal(entry.node.move) && !!entry.node.move.promotion,
      });

      processedRef.current.add(entry.node);
      if (quality) {
        setMoveQuality(quality, entry.path);
      }
    }
  }, [root, linesVersion, setMoveQuality, store]);

  return (
    <>
      {engines
        .filter((engine) => engine.loaded)
        .map((engine) => (
          <EngineLines key={engine.id} tab={tab.value} engine={engine} onChange={handleLines} />
        ))}
    </>
  );
}

export default LiveAnnotator;
