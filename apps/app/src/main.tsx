import { render } from 'preact';
import { App } from './app';
import { store } from './store';
import './styles.css';

document.documentElement.lang = store.i18n.locale.code;
render(<App />, document.getElementById('app')!);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('./sw.js');
}
