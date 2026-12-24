import { isBackup } from '@pentolino/recipe';
import { render } from 'preact';
import { App } from './app';
import { onLaunch, resolveText } from './incoming';
import { showPage } from './screens/Recipes';
import { enableDpad } from './native/dpad';
import { startPwa } from './pwa';
import { store } from './store';
import './styles.css';

/** Aus einer anderen App geteilt: gleich in die Rezeptprüfung, eine Sicherung direkt zum Laden. */
async function take(shared: string): Promise<void> {
  store.set({ guide: false });
  if (isBackup(shared)) return store.openBackup(shared);
  const incoming = await resolveText(shared);
  if (incoming === null) return;
  showPage('import');
  store.set({ tab: 'recipes', incoming: incoming || null });
}

document.documentElement.lang = store.i18n.locale.code;
render(<App />, document.getElementById('app')!);
onLaunch((shared) => void take(shared));
if (import.meta.env.MODE === 'android') enableDpad();
// Nur über http(s), nicht beim Öffnen als Datei (file://). Die Android-App bringt alles selbst mit.
else if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) startPwa((shared) => void take(shared));
