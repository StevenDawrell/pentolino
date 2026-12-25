import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { store, useStore, type Tab } from './store';
import { tintSystemBars } from './systembars';
import { IconAi, IconCook, IconManual, IconRecipes, IconSettings } from './ui/icons';
import { Home } from './screens/Home';
import { Overview } from './screens/Overview';
import { Cook } from './screens/Cook';
import { Done } from './screens/Done';
import { Manual } from './screens/Manual';
import { Recipes } from './screens/Recipes';
import { Ai } from './screens/Ai';
import { SettingsScreen } from './screens/Settings';
import { Egg, eggTap } from './ui/Egg';
import { ConnectGuide } from './ui/ConnectGuide';
import { Restore } from './ui/Restore';
import { AccessGate } from './ui/AccessGate';
import { InstallTab } from './ui/Install';
import { TimerButton, TimerPanel, TimerRow } from './ui/Timers';

const TABS: { id: Tab; icon: () => ComponentChildren; key: 'nav.cook' | 'nav.manual' | 'nav.recipes' | 'nav.ai' | 'nav.settings' }[] = [
  { id: 'cook', icon: IconCook, key: 'nav.cook' },
  { id: 'manual', icon: IconManual, key: 'nav.manual' },
  { id: 'recipes', icon: IconRecipes, key: 'nav.recipes' },
  { id: 'ai', icon: IconAi, key: 'nav.ai' },
  { id: 'settings', icon: IconSettings, key: 'nav.settings' },
];

export function App() {
  const s = useStore();
  const t = store.t;
  const main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [s.tab, s.screen]);
  useEffect(() => tintSystemBars(s.settings.theme), [s.settings.theme]);
  const theme = s.settings.theme === 'dark' ? '' : ` t-${s.settings.theme}`;
  const title =
    s.tab === 'cook'
      ? s.screen === 'home' ? t('home.title') : (store.current?.recipe.title ?? t('nav.cook'))
      : t(TABS.find((x) => x.id === s.tab)!.key);
  const conn = s.status.connected ? t(`conn.${s.status.transport}`) : t('conn.off');

  return (
    <div class={`app${theme}`}>
      {/* Unter einem großen Fenster ist nichts bedienbar, auch nicht per Fernbedienung oder Vorleser. */}
      <nav class="rail" aria-label="Pentolino" inert={s.guide || !!s.restore}>
        <div class="brand"><b onClick={eggTap}>Pentolino</b><span>{t('app.tagline')}</span></div>
        {TABS.map(({ id, icon: Icon, key }) => (
          <button type="button" class={`tab${s.tab === id ? ' on' : ''}`} aria-current={s.tab === id ? 'page' : undefined} onClick={() => store.set({ tab: id })}>
            <Icon />
            {t(key)}
          </button>
        ))}
        <InstallTab />
      </nav>
      <main ref={main} class="main" inert={s.guide || !!s.restore}>
        <header class="top">
          <h1>{title}</h1>
          <span class="pill"><span class="dot" style={s.status.connected ? undefined : { background: 'var(--err)' }} />Compact · {conn}</span>
          <label class="pill voice">
            {t('top.voice')}
            <input type="checkbox" role="switch" class="switch" checked={s.settings.voice} onChange={(e) => {
              const voice = (e.target as HTMLInputElement).checked;
              store.settings({ voice });
              store.toast(t(voice ? 'top.voiceOn' : 'top.voiceOff'));
            }} />
          </label>
          <TimerButton />
          <button type="button" class="stop" onClick={() => void store.emergencyStop()}>{t('top.stop')}</button>
          <TimerRow />
        </header>
        {s.timerPanel && <TimerPanel />}
        {s.tab === 'cook' && s.screen === 'home' && <Home />}
        {s.tab === 'cook' && s.screen === 'overview' && <Overview />}
        {s.tab === 'cook' && s.screen === 'cook' && <Cook />}
        {s.tab === 'cook' && s.screen === 'done' && <Done />}
        {s.tab === 'manual' && <Manual />}
        {s.tab === 'recipes' && <Recipes />}
        {s.tab === 'ai' && <Ai />}
        {s.tab === 'settings' && <SettingsScreen />}
      </main>
      {s.guide && <ConnectGuide />}
      {s.restore && <Restore />}
      {s.access && <AccessGate access={s.access} />}
      {s.egg && <Egg />}
      {s.toast && <div class="toast" role="status">{s.toast}</div>}
    </div>
  );
}
