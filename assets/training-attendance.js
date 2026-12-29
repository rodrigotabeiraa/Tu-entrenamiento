const initialAttendance = [
  "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18",
  "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-28"
];
const initialAttendanceProfiles = new Set(["roy", "valentina"]);

function attendanceDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2,"0"),
    String(date.getDate()).padStart(2,"0")
  ].join("-");
}

function completedTraining(session) {
  return Array.isArray(session.exercises) &&
    session.exercises.some(exercise => exercise.checks?.some(Boolean));
}

function recordedTrainingDate(session) {
  if (session.date) return session.date;
  if (!session.week || ![1,3,5].includes(Number(session.day))) return "";
  const date = new Date(session.week + "T12:00:00");
  date.setDate(date.getDate() + Number(session.day) - 1);
  return attendanceDateKey(date);
}

function trainingAttendance(profileKey, sessions, today = attendanceDateKey(new Date())) {
  const previous = initialAttendanceProfiles.has(profileKey) ? initialAttendance : [];
  const recorded = sessions.filter(completedTraining).map(recordedTrainingDate);
  return [...new Set([...previous, ...recorded])].filter(date => date && date <= today).sort();
}


// Opening or entering a weight in an empty slot is not a completed workout.
// Set the activity date on the first checked series, then preserve it during
// ordinary edits and sync. Existing records and slot identifiers stay intact.
function gymTrainingDateForSave(session,base,today) {
  if(!session.date||(!completedTraining(base||{})&&completedTraining(session)))return today;
  return session.date;
}
