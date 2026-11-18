// Apply the browser preference before the marketplace styles paint.
try {
  const appearance = localStorage.getItem('kioski-appearance');
  if (appearance === 'dark' || appearance === 'light') {
    document.documentElement.dataset.appearance = appearance;
    document.querySelector('meta[name="color-scheme"]').content = appearance;
  }
} catch { /* Follow the system setting when browser storage is unavailable. */ }
