export function initials(username) {
  const cleaned = (username || "?").replace(/[^A-Za-z0-9]/g, "");
  return (cleaned.slice(0, 2) || "?").toUpperCase();
}

export function workoutTitle(workout) {
  const named = workout.notes?.trim();
  if (named) return named;
  const group = workout.exercises[0]?.muscle_group || "workout";
  return `${muscleLabel(group)} day`;
}

export function muscleLabel(group) {
  return group.replace("_", " ");
}

export function plural(count, noun) {
  return `${count.toLocaleString("en-GB")} ${noun}${count === 1 ? "" : "s"}`;
}

export function volumeKg(workout) {
  return workout.exercises.reduce(
    (sum, exercise) => sum + exercise.sets.reduce((inner, set) => inner + set.reps * Number(set.weight), 0),
    0,
  );
}

export function formatKg(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return number.toLocaleString("en-GB", { maximumFractionDigits: 2 });
}

export function relativeTime(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function formatSet(set) {
  const weight = Number(set.weight);
  return weight > 0 ? `${set.reps} × ${formatKg(weight)} kg` : plural(set.reps, "rep");
}

export function topSet(sets) {
  return sets.reduce((top, set) => {
    const heavier = Number(set.weight) - Number(top.weight);
    return heavier > 0 || (heavier === 0 && set.reps > top.reps) ? set : top;
  });
}

export function previewSets(workout) {
  return workout.exercises.slice(0, 3).map((exercise) => ({
    key: exercise.id,
    label: exercise.name,
    detail: formatSet(topSet(exercise.sets)),
    isPr: exercise.sets.some((set) => set.is_pr),
  }));
}

export function ordinal(value) {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  const last = value % 10;
  if (last === 1) return `${value}st`;
  if (last === 2) return `${value}nd`;
  if (last === 3) return `${value}rd`;
  return `${value}th`;
}

export function formatClock(totalSeconds) {
  const seconds = Math.max(0, totalSeconds);
  const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const remain = String(seconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${remain}`;
}
