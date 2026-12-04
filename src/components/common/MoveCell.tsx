import { Box, rgba, useMantineTheme } from "@mantine/core";
import { IconFlag } from "@tabler/icons-react";
import { useAtom } from "jotai";
import type { ReactNode, RefObject } from "react";
import { currentShowCommentsAtom, moveNotationTypeAtom } from "@/state/atoms";
import MoveQualityIcon from "@/components/common/MoveQualityIcon";
import {
  ANNOTATION_INFO,
  type Annotation,
  addPieceSymbol,
  getPrimaryAnnotation,
} from "@/utils/annotation";
import {
  getMoveQualityForAnnotation,
  MOVE_QUALITY_COLOR,
  type MoveQuality,
} from "@/utils/moveIcons";
import classes from "./MoveCell.module.css";

interface MoveCellProps {
  annotations: Annotation[];
  moveQuality?: MoveQuality;
  isStart: boolean;
  isCurrentVariation: boolean;
  move: string;
  book?: boolean;
  onClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  fullWidth?: boolean;
  rightAccessory?: ReactNode;
  ref?: RefObject<HTMLButtonElement>;
}

function MoveCell(props: MoveCellProps) {
  const [moveNotationType] = useAtom(moveNotationTypeAtom);
  const [showComments] = useAtom(currentShowCommentsAtom);
  const visualAnnotation = showComments ? getPrimaryAnnotation(props.annotations) : "";

  const color =
    (showComments && props.moveQuality
      ? MOVE_QUALITY_COLOR[props.moveQuality]
      : ANNOTATION_INFO[visualAnnotation]?.color) || "gray";
  const theme = useMantineTheme();
  const hoverOpacity = props.isCurrentVariation ? 0.25 : 0.1;
  let baseLight = theme.colors.gray[8];
  let hoverLight = rgba(baseLight, hoverOpacity);
  let baseDark = theme.colors.gray[1];
  let hoverDark = rgba(baseDark, hoverOpacity);
  let darkBg = "transparent";
  let lightBg = "transparent";

  if (color !== "gray") {
    baseLight = theme.colors[color][6];
    hoverLight = rgba(baseLight, hoverOpacity);
    baseDark = theme.colors[color][6];
    hoverDark = rgba(baseDark, hoverOpacity);
  }

  if (props.isCurrentVariation) {
    darkBg = rgba(theme.colors[color][6], 0.2);
    lightBg = rgba(theme.colors[color][6], 0.2);
    hoverLight = rgba(lightBg, 0.25);
    hoverDark = rgba(darkBg, 0.25);
  }

  return (
    <Box
      ref={props.ref}
      component="button"
      className={`${classes.cell} ${props.fullWidth ? classes.cellFullWidth : ""}`}
      style={{
        "--light-color": baseLight,
        "--light-hover-color": hoverLight,
        "--dark-color": baseDark,
        "--dark-hover-color": hoverDark,
        "--dark-bg": darkBg,
        "--light-bg": lightBg,
      }}
      onClick={props.onClick}
      onContextMenu={props.onContextMenu}
    >
      <Box component="span" className={classes.moveText}>
        {props.isStart && <IconFlag style={{ marginRight: 5 }} size="0.875rem" />}
        {moveNotationType === "symbols" ? addPieceSymbol(props.move) : props.move}
        {showComments && props.moveQuality && (
          <MoveQualityIcon
            quality={props.moveQuality}
            alt={props.moveQuality}
            w={16}
            h={16}
            style={{ marginLeft: 2, flexShrink: 0 }}
          />
        )}
        {showComments && !props.moveQuality && props.book && (
          <MoveQualityIcon
            quality="book"
            alt="Book"
            w={16}
            h={16}
            style={{ marginLeft: 2, flexShrink: 0 }}
          />
        )}
        {showComments &&
          props.annotations.map((annotation) => {
            const moveQuality = getMoveQualityForAnnotation(annotation);
            // A computed quality already renders the move-quality icon, so the
            // matching PGN annotation would only duplicate it.
            if (props.moveQuality && moveQuality) return null;
            return moveQuality ? (
              <MoveQualityIcon
                key={annotation}
                quality={moveQuality}
                alt={annotation}
                w={16}
                h={16}
                style={{ marginLeft: 2, flexShrink: 0 }}
              />
            ) : (
              <span key={annotation}>{annotation}</span>
            );
          })}
      </Box>
      {props.rightAccessory && (
        <Box component="span" className={classes.rightAccessory}>
          {props.rightAccessory}
        </Box>
      )}
    </Box>
  );
}

export default MoveCell;
