import { render } from 'preact';
import { App } from './app';
import { onShared, resolveText } from './incoming';
import { showImport } from './screens/Recipes';
import { enableDpad } from './native/dpad';
import { store } from './store';
import './styles.css';

document.documentElement.lang = store.i18n.locale.code;
render(<App />, document.getElementById('app')!);
if (import.meta.env.MODE === 'android') enableDpad();
// Aus einer anderen App geteilt: gleich in die Rezeptprüfung.
onShared((shared) => void resolveText(shared).then((incoming) => {
  if (!incoming) return;
  showImport();
  store.set({ tab: 'recipes', guide: false, incoming });
}));

// Service Worker nur über http(s) – nicht beim Öffnen als Datei (file://).
// Die Android-App bringt alle Dateien selbst mit.
if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.MODE !== 'android' && location.protocol.startsWith('http')) {
  void navigator.serviceWorker.register('./sw.js');
}
