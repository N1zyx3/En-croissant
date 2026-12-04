import type { StoreApi } from "zustand";
import { commands, type GoMode } from "@/bindings";
import type { TreeStoreState } from "@/state/store/tree";
import { getMainLine } from "./chess";
import type { Engine, LocalEngine } from "./engines";

export type ReportSettings = {
    novelty: boolean;
    reversed: boolean;
    variations: boolean;
    goMode: Exclude<GoMode, { t: "Infinite" }>;
    engine: string;
};

export function getLocalEngines(engines: Engine[] | undefined): LocalEngine[] {
    return (engines ?? []).filter((engine): engine is LocalEngine => engine.type === "local");
}

export function selectReportEngine(
    engines: Engine[] | undefined,
    preferredEngineId: string,
): LocalEngine | undefined {
    const localEngines = getLocalEngines(engines);
    return localEngines.find((engine) => engine.id === preferredEngineId) ?? localEngines[0];
}

export type GameReportResult = { ok: true } | { ok: false; error: string };

export async function generateGameReport({
    id,
    store,
    settings,
    engine,
    referenceDb,
}: {
    id: string;
    store: StoreApi<TreeStoreState>;
    settings: ReportSettings;
    engine: LocalEngine;
    referenceDb: string | null;
}): Promise<GameReportResult> {
    const state = store.getState();
    const engineSettings = (engine.settings ?? []).map((setting) => ({
        ...setting,
        value: setting.value?.toString() ?? "",
    }));

    state.setReportInProgress(true);
    try {
        const analysis = await commands.analyzeGame(
            `report_${id}`,
            engine.path,
            settings.goMode,
            {
                annotateNovelties: settings.novelty,
                fen: state.root.fen,
                referenceDb,
                reversed: settings.reversed,
                moves: getMainLine(state.root),
            },
            engineSettings,
        );

        if (analysis.status !== "ok") {
            return { ok: false, error: analysis.error };
        }

        store.getState().addAnalysis(analysis.data, {
            showVariations: settings.variations,
            annotateOpeningBook: true,
        });
        return { ok: true };
    } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
    } finally {
        store.getState().setReportInProgress(false);
    }
}
