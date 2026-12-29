// Reports contain data supplied by athletes (or imported from JSON).
// Validate before rendering, calculating totals or producing a PDF.
function isGymRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isGymDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isGymLogValues(values) {
  return values == null || (Array.isArray(values) && values.every(value =>
    value == null || typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))));
}

function isGymReportExercise(exercise) {
  if (!isGymRecord(exercise) || typeof exercise.name !== "string" ||
      !exercise.name.trim() || !Number.isInteger(exercise.sets) ||
      exercise.sets < 1 || exercise.sets > 30 ||
      !Array.isArray(exercise.checks) ||
      !exercise.checks.every(value => typeof value === "boolean")) return false;

  if (exercise.isExtra != null && typeof exercise.isExtra !== "boolean") return false;
  if (exercise.parts != null && (!Array.isArray(exercise.parts) ||
      !exercise.parts.every(part => isGymRecord(part) && typeof part.label === "string"))) return false;
  return exercise.logs == null || (Array.isArray(exercise.logs) &&
    exercise.logs.every(log => log == null || (isGymRecord(log) &&
      isGymLogValues(log.weights) && isGymLogValues(log.reps))));
}

function isGymReportSession(session) {
  return isGymRecord(session) && [1, 3, 5, 2, 4, 6].includes(session.day) &&
    (isGymDate(session.date) || (session.date == null && [1,3,5].includes(session.day))) &&
    Array.isArray(session.exercises) && session.exercises.every(isGymReportExercise);
}

function isGymReport(report) {
  return isGymRecord(report) && report.type === "gym-report-v3" &&
    typeof report.person === "string" && typeof report.name === "string" &&
    isGymDate(report.week) && Array.isArray(report.sessions) &&
    report.sessions.length<=6 && report.sessions.every(isGymReportSession) && new Set(report.sessions.map(s=>s.day)).size===report.sessions.length;
}
