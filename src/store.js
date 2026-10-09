const KEY = 'habit-tracker:v1';

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data.habits) ? data.habits : [];
  } catch {
    return [];
  }
}

export function save(habits) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, habits }));
  } catch (err) {
    console.error('Could not save habits', err);
  }
}
