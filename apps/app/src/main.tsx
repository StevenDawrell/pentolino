import { render } from 'preact';
import { App } from './app';
import { store } from './store';
import './styles.css';

document.documentElement.lang = store.i18n.locale.code;
render(<App />, document.getElementById('app')!);

// Service Worker nur über http(s) – nicht beim Öffnen als Datei (file://).
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol.startsWith('http')) {
  void navigator.serviceWorker.register('./sw.js');
}
