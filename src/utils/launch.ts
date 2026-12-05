import { notifications } from "@mantine/notifications";
import { error } from "@tauri-apps/plugin-log";
import i18n from "i18next";
import { getDefaultStore } from "jotai";
import type { TreeStore } from "@/state/store/tree";
import {
    analysisTabFamily,
    loadEngines,
    loadReferenceDb,
    reportSettingsAtom,
    tabFamily,
} from "@/state/atoms";
import { parsePGN } from "./chess";
import { openFile } from "./files";
import { getGameFromUrl } from "./import";
import { generateGameReport, selectReportEngine } from "./report";
import { prepareTabStore } from "./tabStore";
import { createTab, type Tab } from "./tabs";
import { getGameName } from "./treeReducer";

export async function openCommandLineFile(
    file: string,
    setTabs: React.Dispatch<React.SetStateAction<Tab[]>>,
    setActiveTab: React.Dispatch<React.SetStateAction<string | null>>,
    navigateToBoard: () => Promise<unknown>,
) {
    if (/^encroissant:/i.test(file)) return;
    try {
        await openFile(file, setTabs, setActiveTab);
        await navigateToBoard();
    } catch (e) {
        error(`Failed to open command-line file: ${file} - ${e}`);
        notifications.show({
            title: "Failed to open file",
            message: e instanceof Error ? e.message : String(e),
            color: "red",
        });
    }
}

async function generateImportedGameReport(tabId: string, tabStore: TreeStore) {
    try {
        const appStore = getDefaultStore();
        const [engines, referenceDb] = await Promise.all([loadEngines(), loadReferenceDb()]);
        const settings = appStore.get(reportSettingsAtom);
        const engine = selectReportEngine(engines, settings.engine);
        if (!engine) {
            notifications.show({
                title: i18n.t("Common.Error"),
                message: i18n.t("Board.Analysis.EngineRequired"),
                color: "red",
            });
            return;
        }

        const result = await generateGameReport({
            id: tabId,
            store: tabStore,
            // Novelty annotations require a valid reference database. Without one the
            // backend aborts the whole report, so fall back to a report without it.
            settings: {
                ...settings,
                novelty: settings.novelty && referenceDb !== null,
            },
            engine,
            referenceDb,
        });
        if (!result.ok) {
            notifications.show({
                title: i18n.t("Common.Error"),
                message: result.error,
                color: "red",
            });
        }
    } catch (e) {
        error(`Failed to generate report for imported game: ${e}`);
        notifications.show({
            title: i18n.t("Common.Error"),
            message: e instanceof Error ? e.message : String(e),
            color: "red",
        });
    }
}

export const handleDeepLink = async (
    urlStr: string,
    setTabs: React.Dispatch<React.SetStateAction<Tab[]>>,
    setActiveTab: React.Dispatch<React.SetStateAction<string | null>>,
    navigateToBoard: () => Promise<unknown>,
) => {
    let notificationShown = false;
    try {
        const url = new URL(urlStr);
        if (url.protocol !== "encroissant:") return;

        if (url.host === "import") {
            const gameUrl = url.searchParams.get("url");
            if (!gameUrl) {
                throw new Error("No URL parameter provided in encroissant://import");
            }

            notifications.show({
                title: "Importing game",
                message: `Loading game from ${gameUrl}...`,
                loading: true,
                autoClose: false,
                id: "importing-game-link",
            });
            notificationShown = true;

            const pgn = await getGameFromUrl(gameUrl);
            if (!pgn) {
                throw new Error("No PGN data found");
            }

            const tree = await parsePGN(pgn);
            const name = getGameName(tree.headers);

            let tabStore: TreeStore | undefined;
            const tabId = await createTab({
                tab: {
                    name,
                    type: "analysis",
                },
                setTabs,
                setActiveTab,
                pgn,
                onCreated: (id) => {
                    tabStore = prepareTabStore(id);
                },
            });

            const store = getDefaultStore();
            // Imported games open on the analysis tab and its report sub-tab.
            store.set(tabFamily(tabId), "analysis");
            store.set(analysisTabFamily(tabId), "report");

            // The report runs on the same store the board will render.
            if (tabStore) {
                void generateImportedGameReport(tabId, tabStore);
            }

            await navigateToBoard();

            notifications.update({
                id: "importing-game-link",
                title: "Import successful",
                message: "Game imported successfully",
                color: "green",
                autoClose: 3000,
                loading: false,
            });
        }
    } catch (e) {
        error(`Failed to handle deep link URL: ${urlStr} - ${e}`);
        const errorMessage = e instanceof Error ? e.message : String(e);
        if (notificationShown) {
            notifications.update({
                id: "importing-game-link",
                title: "Import failed",
                message: errorMessage,
                color: "red",
                autoClose: 5000,
                loading: false,
            });
        } else {
            notifications.show({
                title: "Import error",
                message: errorMessage,
                color: "red",
            });
        }
    }
};
