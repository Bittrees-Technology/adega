import React, {useEffect, useState} from 'react';
import {appearanceModes, isAppearance} from '../shared/appearance.mjs';
import {api} from './client.jsx';
import {useLocale} from './locale.jsx';

function applyAppearance(mode) {
  document.documentElement.dataset.appearance = mode;
  document.querySelector('meta[name="color-scheme"]').content = mode === 'system' ? 'light dark' : mode;
  try { localStorage.setItem('kioski-appearance', mode); } catch { /* The current page still changes. */ }
}

export function useAppearance(account, refresh) {
  const [mode, setMode] = useState(() => document.documentElement.dataset.appearance || 'system');
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const saved = account?.appearance;
  useEffect(() => {
    if (isAppearance(saved)) {
      setMode(saved);
      applyAppearance(saved);
    }
  }, [saved]);

  async function choose(next) {
    if (saving) return;
    setSaveFailed(false);
    setMode(next);
    applyAppearance(next);
    if (!account) return;
    setSaving(true);
    try {
      await api('settings/appearance', {data:{appearance:next}});
      refresh();
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return {mode, choose, saving, saveFailed};
}

export function AppearanceSettings({account, ready, appearance}) {
  const {t} = useLocale();
  return <section className="panel appearance-settings">
    <h1>{t('Appearance')}</h1>
    <p>{t(account ? 'Your theme is saved to your account and this browser.' : 'Your theme is saved in this browser.')}</p>
    <div className="appearance-options" role="group" aria-label={t('Appearance')}>
      {Object.entries(appearanceModes).map(([mode, label]) =>
        <button key={mode} type="button" aria-pressed={appearance.mode === mode} disabled={!ready || appearance.saving}
          onClick={() => void appearance.choose(mode)}>{t(label)}</button>)}
    </div>
    {appearance.saveFailed && <p role="alert">{t('Could not save to your account. Select the theme again to retry.')}</p>}
  </section>;
}
