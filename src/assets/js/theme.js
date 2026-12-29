(() => {
  const key = 'willjobs-theme';
  const root = document.documentElement;
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  let preference;
  let toggle;

  function applyTheme(value) {
    preference = value === 'light' || value === 'dark' ? value : undefined;
    if (preference) root.dataset.theme = preference;
    else delete root.dataset.theme;

    if (!toggle) return;
    const dark = preference ? preference === 'dark' : systemTheme.matches;
    toggle.setAttribute('aria-pressed', String(dark));
    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  }

  try {
    applyTheme(localStorage.getItem(key));
  } catch {
    applyTheme();
  }

  systemTheme.addEventListener('change', () => applyTheme(preference));
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) applyTheme(event.newValue);
  });

  document.addEventListener('DOMContentLoaded', () => {
    const slot = document.querySelector('[data-theme-toggle]');
    if (!slot) return;

    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'theme-toggle';
    toggle.setAttribute('aria-label', 'Dark mode');
    toggle.innerHTML = `
      <svg class="theme-icon-moon" aria-hidden="true" viewBox="0 0 24 24">
        <path d="M20.9 13.35a8.9 8.9 0 0 1-10.25-10.25A9 9 0 1 0 20.9 13.35Z"/>
      </svg>
      <svg class="theme-icon-sun" aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4"/>
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42M6.35 17.65l-1.42 1.42"/>
      </svg>
    `;
    toggle.addEventListener('click', () => {
      applyTheme(toggle.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark');
      try {
        localStorage.setItem(key, preference);
      } catch {
        // The selected theme still applies to this page when storage is blocked.
      }
    });
    applyTheme(preference);
    slot.append(toggle);
  });
})();
