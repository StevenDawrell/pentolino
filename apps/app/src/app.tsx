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
import { MissingKit } from './ui/Kit';
import { AccessGate } from './ui/AccessGate';
import { TimerButton, TimerPanel, TimerRow } from './ui/Timers';

const TABS: { id: Tab; icon: () => ComponentChildren; key: 'nav.cook' | 'nav.manual' | 'nav.recipes' | 'nav.ai' }[] = [
  { id: 'cook', icon: IconCook, key: 'nav.cook' },
  { id: 'manual', icon: IconManual, key: 'nav.manual' },
  { id: 'recipes', icon: IconRecipes, key: 'nav.recipes' },
  { id: 'ai', icon: IconAi, key: 'nav.ai' },
];

export function App() {
  const s = useStore();
  const t = store.t;
  const main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [s.tab, s.screen]);
  useEffect(() => tintSystemBars(s.settings.theme), [s.settings.theme]);
  const theme = s.settings.theme === 'dark' ? '' : ` t-${s.settings.theme}`;
  const home = s.tab === 'cook' && s.screen === 'home';
  /** Neben den Reitern am PC wäre der Name des Reiters doppelt. Dort steht nur der Rezeptname. */
  const cooking = s.tab === 'cook' && !home;
  const title = home ? 'Pentolino' : cooking ? (store.current?.recipe.title ?? t('nav.cook')) : t(`nav.${s.tab}`);
  const conn = s.status.connected ? t(`conn.${s.status.transport}`) : t('conn.off');

  /** Unter einem großen Fenster ist nichts bedienbar, auch nicht per Fernbedienung oder Vorleser. */
  const covered = s.guide || !!s.restore;

  return (
    <div class={`app${theme}`}>
      <nav class="rail" aria-label="Pentolino" inert={covered}>
        <div class="brand"><b onClick={eggTap}>Pentolino</b></div>
        {TABS.map(({ id, icon: Icon, key }) => (
          <button type="button" class={`tab${s.tab === id ? ' on' : ''}`} aria-current={s.tab === id ? 'page' : undefined} onClick={() => store.set({ tab: id })}>
            <Icon />
            {t(key)}
          </button>
        ))}
      </nav>
      <header class="top" inert={covered}>
        <h1 class={cooking ? undefined : 'same'} onClick={home ? eggTap : undefined}>{title}</h1>
        {s.status.connected
          ? <span class="pill"><span class="dot" />{conn}</span>
          : <button type="button" class="pill" title={t('home.quick.connect')} onClick={() => store.askConnect()}><span class="dot off" />{conn}</button>}
        <label class="pill voice">
          {t('top.voice')}
          <input type="checkbox" role="switch" class="switch" checked={s.settings.voice} onChange={(e) => {
            const voice = (e.target as HTMLInputElement).checked;
            store.settings({ voice });
            store.toast(t(voice ? 'top.voiceOn' : 'top.voiceOff'));
          }} />
        </label>
        <TimerButton />
        <button type="button" class={`gear${s.tab === 'settings' ? ' on' : ''}`} aria-label={t('nav.settings')} title={t('nav.settings')} aria-current={s.tab === 'settings' ? 'page' : undefined} onClick={() => store.set({ tab: 'settings' })}><IconSettings /></button>
        <button type="button" class="stop" onClick={() => void store.emergencyStop()}>{t('top.stop')}</button>
      </header>
      <TimerRow inert={covered} />
      <main ref={main} class="main" inert={covered}>
        {s.timerPanel && <TimerPanel />}
        {s.tab === 'cook' && s.screen === 'home' && <Home />}
        {s.tab === 'cook' && s.screen === 'overview' && <Overview />}
        {s.tab === 'cook' && s.screen === 'kit' && <MissingKit />}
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
