/** days = 0 means everything: «before» is then tomorrow. */
export const beforeOf = (days: number) => new Date(Date.now() + (days > 0 ? -days : 1) * 864e5).toISOString();
