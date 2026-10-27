/** How a planned target reads on screen: "3 × 10", or "3 × 6-10" for a rep range. */
export function targetLabel(t: {
  target_sets: number;
  target_reps: number;
  target_reps_max: number | null;
}): string {
  const reps =
    t.target_reps_max && t.target_reps_max > t.target_reps
      ? `${t.target_reps}-${t.target_reps_max}`
      : String(t.target_reps);
  return `${t.target_sets} × ${reps}`;
}
