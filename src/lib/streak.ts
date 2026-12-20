const IST = 5.5 * 60 * 60 * 1000;
const istDay = (d: Date) => Math.floor((d.getTime() + IST) / 86400000);

export function streakFrom(sessionDates: Date[], now = new Date()): number {
  const days = [...new Set(sessionDates.map(istDay))].sort((a, b) => b - a);
  const today = istDay(now);
  if (days.length === 0 || days[0] < today - 1) return 0;
  let streak = 1;
  for (let i = 1; i < days.length; i++) {
    if (days[i] === days[i - 1] - 1) streak++;
    else break;
  }
  return streak;
}
