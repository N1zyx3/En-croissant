import { Box, Paper, Portal, Stack } from "@mantine/core";
import { useLoaderData, useNavigate } from "@tanstack/react-router";
import { useAtom, useAtomValue, useSetAtom, useStore as useJotaiStore } from "jotai";
import { useCallback, useContext, useEffect, useRef } from "react";
import { useStore } from "zustand";
import {
  currentAnalysisTabAtom,
  enginesAtom,
  followLiveFamily,
  liveEngineInitializedFamily,
  livePollIntervalFamily,
  liveRefreshFamily,
  tabEngineSettingsFamily,
  tabsAtom,
} from "@/state/atoms";
import { parsePGN } from "@/utils/chess";
import { getTvChannels, getTvGamePgn } from "@/utils/live/lichess";
import { saveToFile, type Tab } from "@/utils/tabs";
import { countMainPly } from "@/utils/treeReducer";
import Board from "../boards/Board";
import EvalListener from "../boards/EvalListener";
import GameNotation from "../common/GameNotation";
import MoveControls from "../common/MoveControls";
import { TreeStateContext } from "../common/TreeStateContext";
import AnalysisPanel from "../panels/analysis/AnalysisPanel";
import LiveAnnotator from "./LiveAnnotator";
import LiveHeader from "./LiveHeader";
import LiveSync from "./LiveSync";

function LiveGame({ tab }: { tab: Tab }) {
  const { documentDir } = useLoaderData({ from: "/" });
  const navigate = useNavigate();
  const store = useContext(TreeStateContext)!;
  const atomStore = useJotaiStore();
  const setTabs = useSetAtom(tabsAtom);
  const [, setAnalysisTab] = useAtom(currentAnalysisTabAtom);
  const engines = useAtomValue(enginesAtom);
  const [followLive, setFollowLive] = useAtom(followLiveFamily(tab.value));
  const [engineInitialized, setEngineInitialized] = useAtom(liveEngineInitializedFamily(tab.value));
  const [, setPollInterval] = useAtom(livePollIntervalFamily(tab.value));
  const [, setRefreshNonce] = useAtom(liveRefreshFamily(tab.value));

  const position = useStore(store, (s) => s.position);
  const mainlinePly = useStore(store, (s) => countMainPly(s.root));

  const boardRef = useRef<HTMLDivElement | null>(null);
  const initialized = useRef(false);

  // Live tabs analyse on their own: enable the first loaded engine for 1.5s
  // per position, once per tab, so a later user choice is not overwritten.
  useEffect(() => {
    if (engineInitialized) return;
    const engine = (engines ?? []).find((item) => item.loaded);
    if (!engine) return;

    atomStore.set(
      tabEngineSettingsFamily({
        tab: tab.value,
        engineId: engine.id,
        defaultSettings: engine.settings ?? undefined,
        defaultGo: engine.go ?? undefined,
      }),
      {
        enabled: true,
        settings: engine.settings ?? [],
        go: { t: "Time", c: 1500 },
        synced: false,
      },
    );
    setEngineInitialized(true);
  }, [atomStore, engineInitialized, engines, setEngineInitialized, tab.value]);

  useEffect(() => {
    const kind = tab.liveSource?.kind;
    setPollInterval(kind === "lichess-broadcast" ? 5000 : kind === "chesscom" ? 3000 : 2000);
  }, [tab.liveSource?.kind, setPollInterval]);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      if (followLive) {
        store.getState().goToEnd();
      }
      return;
    }
    if (!followLive) return;
    if (position.length !== mainlinePly || position.some((index) => index !== 0)) {
      setFollowLive(false);
    }
  }, [position, mainlinePly, followLive, setFollowLive, store]);

  const handleAnalyze = useCallback(() => {
    setTabs((previous) =>
      previous.map((item) =>
        item.value === tab.value ? { ...item, type: "analysis", liveSource: undefined } : item,
      ),
    );
  }, [setTabs, tab.value]);

  const handleSavePgn = useCallback(async () => {
    await saveToFile({
      dir: documentDir,
      tab,
      setTabs,
      store,
      isUserSave: true,
    });
  }, [documentDir, tab, setTabs, store]);

  const handleRefresh = useCallback(async () => {
    const source = tab.liveSource;
    if (source?.kind === "lichess-tv") {
      try {
        const channels = await getTvChannels();
        const channel = channels.find((item) => item.channel === source.channel);
        if (channel && channel.gameId !== source.gameId) {
          const pgn = await getTvGamePgn(channel.gameId);
          store.getState().setState(await parsePGN(pgn));
          setTabs((previous) =>
            previous.map((item) =>
              item.value === tab.value && item.liveSource?.kind === "lichess-tv"
                ? {
                    ...item,
                    liveSource: { ...item.liveSource, gameId: channel.gameId },
                  }
                : item,
            ),
          );
          setFollowLive(true);
          store.getState().goToEnd();
        }
      } catch (error) {
        console.error("Failed to refresh live channel", error);
      }
    }
    setRefreshNonce((value) => value + 1);
  }, [tab.liveSource, tab.value, setTabs, setFollowLive, setRefreshNonce, store]);

  const handleChangeGame = useCallback(() => {
    navigate({ to: "/live" });
  }, [navigate]);

  const handleShowReport = useCallback(() => {
    setAnalysisTab("report");
  }, [setAnalysisTab]);

  return (
    <>
      <EvalListener />
      <LiveAnnotator tab={tab} />
      <LiveSync tab={tab} />
      <Portal target="#left" style={{ height: "100%" }}>
        <Board editingMode={false} viewOnly disableVariations boardRef={boardRef} />
      </Portal>
      <Portal target="#topRight" style={{ height: "100%" }}>
        <Paper withBorder h="100%" p="sm">
          <Stack h="100%" gap="xs">
            <LiveHeader
              tab={tab}
              onAnalyze={handleAnalyze}
              onSavePgn={handleSavePgn}
              onRefresh={handleRefresh}
              onChangeGame={handleChangeGame}
              onShowReport={handleShowReport}
            />
            <Box style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
              <AnalysisPanel />
            </Box>
          </Stack>
        </Paper>
      </Portal>
      <Portal target="#bottomRight" style={{ height: "100%" }}>
        <Stack h="100%" gap="xs">
          <GameNotation topBar />
          <MoveControls readOnly />
        </Stack>
      </Portal>
    </>
  );
}

export default LiveGame;
