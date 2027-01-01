import { PAGE_LINE, SHOW_STEPS } from './page-script';

/**
 * Lesezeichen für Rezeptseiten: kopiert den sichtbaren Text und die Rezeptdaten, die die Seite schon geladen hat.
 * Läuft nur auf der Seite, die man selbst geöffnet hat. Pentolino ruft keine fremden Seiten ab (Browser verbieten das auch).
 */
export const bookmarklet = (done: string): string => `javascript:${encodeURIComponent(`(async()=>{
if(${SHOW_STEPS})await new Promise(r=>setTimeout(r,700));
const t=document.body.innerText+${PAGE_LINE}+'\\nQuelle: '+location.href;
try{await navigator.clipboard.writeText(t)}catch{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();document.execCommand('copy');a.remove()}
alert(${JSON.stringify(done)})})()`)}`;
