import type { CSSProperties } from "react";
import type { Annotation } from "@/utils/annotation";

export const MOVE_CLASSIFICATION_ICONS: Partial<Record<Annotation, string>> = {
  "!!": "/moves/move-brilliant.png",
  "!": "/moves/move-correct.png",
  "!?": "/moves/move-tricky.png",
  "?!": "/moves/move-inaccuracy.png",
  "?": "/moves/move-mistake.png",
  "??": "/moves/move-blunder.png",
  "⊗": "/moves/move-miss.png",
  "□": "/moves/move-forced.svg",
  "=": "/moves/move-equal.png",
  N: "/moves/move-book.png",
};

export function hasMoveClassificationIcon(annotation: Annotation): boolean {
  return annotation in MOVE_CLASSIFICATION_ICONS;
}

export default function MoveClassificationIcon({
  annotation,
  size = "100%",
  style,
}: {
  annotation: Annotation;
  size?: number | string;
  style?: CSSProperties;
}) {
  const src = MOVE_CLASSIFICATION_ICONS[annotation];
  if (!src) return null;

  return (
    <img
      src={src}
      alt={annotation}
      draggable={false}
      style={{
        display: "block",
        width: size,
        height: size,
        objectFit: "contain",
        userSelect: "none",
        ...style,
      }}
    />
  );
}
