"use client";

import { Lottie } from "lottie-react";
import { useReducedMotion } from "framer-motion";
import clsx from "clsx";

type Props = {
  src: string;
  className?: string;
  loop?: boolean;
};

/** Plays a local Lottie JSON; pauses looping when the user prefers reduced motion. */
export function LottieMark({ src, className, loop = true }: Props) {
  const reduce = useReducedMotion();
  return (
    <Lottie
      src={src}
      className={clsx("shrink-0", className)}
      loop={loop && !reduce}
      autoplay={!reduce}
      aria-hidden
    />
  );
}
