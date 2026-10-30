"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";
import { LottieMark } from "./lottie-mark";

type Props = {
  id?: string;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  lottie?: string;
  tone?: "plain" | "sand" | "band";
  children: React.ReactNode;
  className?: string;
};

export function RevealSection({ id, title, description, href, linkLabel = "See all", lottie, tone = "plain", children, className }: Props) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      id={id}
      className={clsx(
        tone === "band" && "border-y border-line bg-white/60",
        tone === "sand" && "bg-sand/40",
        className,
      )}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className={clsx("container-page", tone !== "plain" ? "py-12 sm:py-14" : "py-12 sm:py-14")}>
        <div className="mb-6 flex items-end justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            {lottie && <LottieMark src={lottie} className="mt-0.5 h-12 w-12 sm:h-14 sm:w-14" />}
            <div className="min-w-0">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
          </div>
          {href && (
            <Link href={href} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
              {linkLabel}
            </Link>
          )}
        </div>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </div>
    </motion.section>
  );
}
