import { Center, Grid, Group, Paper, ScrollArea, Stack, Text } from "@mantine/core";
import { IconZoomCheck } from "@tabler/icons-react";
import cx from "clsx";
import equal from "fast-deep-equal";
import { useAtom, useAtomValue } from "jotai";
import React, { memo, useCallback, useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { commands } from "@/bindings";
import EvalChart from "@/components/common/EvalChart";
import MoveQualityIcon from "@/components/common/MoveQualityIcon";
import ProgressButton from "@/components/common/ProgressButton";
import { TreeStateContext } from "@/components/common/TreeStateContext";
import { activeTabAtom, currentReportModalOpenAtom } from "@/state/atoms";
import { getGameStats, getMainLine } from "@/utils/chess";
import {
  MOVE_QUALITY_COLOR,
  MOVE_QUALITY_NAME,
  MOVE_QUALITY_TRANSLATION_KEY,
  SUMMARY_MOVE_QUALITIES,
} from "@/utils/moveIcons";
import classes from "./AnalysisPanel.module.css";
import ReportModal from "./ReportModal";

function ReportPanel() {
  const { t } = useTranslation();

  const activeTab = useAtomValue(activeTabAtom);

  const store = useContext(TreeStateContext)!;
  const root = useStore(store, (s) => s.root);
  const [reportingMode, setReportingMode] = useAtom(currentReportModalOpenAtom);

  const inProgress = useStore(store, (s) => s.report.inProgress);
  const setInProgress = useStore(store, (s) => s.setReportInProgress);

  const stats = useMemo(() => getGameStats(root), [root]);

  const handleCancel = useCallback(() => {
    commands.cancelAnalysis(`report_${activeTab}`);
  }, [activeTab]);

  const openReportingMode = useCallback(() => {
    setReportingMode(true);
  }, [setReportingMode]);

  const closeReportingMode = useCallback(() => {
    setReportingMode(false);
  }, [setReportingMode]);

  return (
    <ScrollArea offsetScrollbars>
      <ReportModal
        tab={activeTab!}
        initialFen={root.fen}
        moves={getMainLine(root)}
        reportingMode={reportingMode}
        closeReportingMode={closeReportingMode}
        setInProgress={setInProgress}
      />
      <Stack mb="lg" gap="0.4rem" mr="xs">
        <ProgressButton
          id={`report_${activeTab}`}
          redoable
          disabled={root.children.length === 0}
          leftIcon={<IconZoomCheck size="0.875rem" />}
          onClick={openReportingMode}
          onCancel={handleCancel}
          initInstalled={false}
          labels={{
            action: t("Board.Analysis.GenerateReport"),
            completed: t("Board.Analysis.ReportGenerated"),
            inProgress: t("Board.Analysis.GeneratingReport"),
          }}
          inProgress={inProgress}
          setInProgress={setInProgress}
        />

        {stats.whiteAccuracy > 0 && stats.blackAccuracy > 0 && (
          <Group grow>
            <AccuracyCard
              color={t("Common.WHITE")}
              accuracy={stats.whiteAccuracy}
              cpl={stats.whiteCPL}
              estimatedRating={stats.whiteEstimatedRating}
            />
            <AccuracyCard
              color={t("Common.BLACK")}
              accuracy={stats.blackAccuracy}
              cpl={stats.blackCPL}
              estimatedRating={stats.blackEstimatedRating}
            />
          </Group>
        )}

        <Paper withBorder p="md">
          <EvalChart isAnalysing={inProgress} startAnalysis={openReportingMode} />
        </Paper>

        <GameStats {...stats} />
      </Stack>
    </ScrollArea>
  );
}

type Stats = ReturnType<typeof getGameStats>;

const GameStats = memo(
  function GameStats({ whiteQualities, blackQualities }: Stats) {
    const { t } = useTranslation();

    const store = useContext(TreeStateContext)!;
    const goToMoveQuality = useStore(store, (s) => s.goToMoveQuality);

    return (
      <Paper withBorder>
        <Grid columns={12} align="center" p="md">
          {SUMMARY_MOVE_QUALITIES.map((quality) => {
            const w = whiteQualities[quality];
            const b = blackQualities[quality];
            const color = MOVE_QUALITY_COLOR[quality];
            const name = MOVE_QUALITY_NAME[quality];
            const translationKey = MOVE_QUALITY_TRANSLATION_KEY[quality];
            return (
              <React.Fragment key={quality}>
                <Grid.Col
                  className={cx(w > 0 && classes.label)}
                  span={3}
                  style={{ textAlign: "center" }}
                  c={w > 0 ? color : undefined}
                  onClick={() => {
                    if (w > 0) {
                      goToMoveQuality(quality, "white");
                    }
                  }}
                >
                  {w}
                </Grid.Col>
                <Grid.Col
                  span={2}
                  style={{ textAlign: "center", fontWeight: "bold" }}
                  c={w + b > 0 ? color : undefined}
                >
                  <Center>
                    <MoveQualityIcon
                      quality={quality}
                      alt={quality}
                      w={20}
                      h={20}
                      style={{ opacity: w + b > 0 ? 1 : 0.55 }}
                    />
                  </Center>
                </Grid.Col>
                <Grid.Col span={4} c={w + b > 0 ? color : undefined}>
                  {t(`Annotate.${translationKey}`, name)}
                </Grid.Col>
                <Grid.Col
                  className={cx(b > 0 && classes.label)}
                  span={3}
                  style={{ textAlign: "center" }}
                  c={b > 0 ? color : undefined}
                  onClick={() => {
                    if (b > 0) {
                      goToMoveQuality(quality, "black");
                    }
                  }}
                >
                  {b}
                </Grid.Col>
              </React.Fragment>
            );
          })}
        </Grid>
      </Paper>
    );
  },
  (prev, next) => {
    return (
      equal(prev.whiteQualities, next.whiteQualities) &&
      equal(prev.blackQualities, next.blackQualities)
    );
  },
);

function AccuracyCard({
  color,
  cpl,
  accuracy,
  estimatedRating,
}: {
  color: string;
  cpl: number;
  accuracy: number;
  estimatedRating: number | null;
}) {
  const { t } = useTranslation();

  return (
    <Paper withBorder p="xs">
      <Group justify="space-between">
        <Stack gap={0} align="start">
          <Text c="dimmed">{color}</Text>
          <Text fz="sm">{cpl.toFixed(1)} ACPL</Text>
          {estimatedRating != null && (
            <Text fz="sm" c="dimmed">
              {t("Board.Analysis.EstimatedRating")}: ~{estimatedRating}
            </Text>
          )}
        </Stack>
        <Stack gap={0} align="center">
          <Text fz="xl" lh="normal">
            {accuracy.toFixed(1)}%
          </Text>
          <Text fz="sm" c="dimmed" lh="normal">
            {t("Board.Analysis.Accuracy")}
          </Text>
        </Stack>
      </Group>
    </Paper>
  );
}
export default ReportPanel;
