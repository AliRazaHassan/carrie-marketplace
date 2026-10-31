/**
 * Re-exports acquisition scoring. Legacy imports keep working.
 * Unknown fields never receive automatic positive scores.
 */
export {
  DEFAULT_WEIGHTS,
  FACTOR_LABELS,
  scoreLead,
  segmentForScore,
  type FactorKey,
  type FactorScore,
  type ScoreEvidenceLevel,
  type ScoreInput,
} from "@/features/vendor-acquisition/scoring";
