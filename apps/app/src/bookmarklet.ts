/**
 * Lesezeichen für Rezeptseiten: wählt die genauere Ansicht „Schritte“, falls es sie gibt,
 * und kopiert den sichtbaren Text. Läuft nur auf der Seite, die man selbst geöffnet hat.
 * Pentolino ruft keine fremden Seiten ab (Browser verbieten das auch).
 */
export const bookmarklet = (done: string): string => `javascript:${encodeURIComponent(`(async()=>{
const b=[...document.querySelectorAll('button,a,span,div,p,label')].filter(e=>!e.children.length&&e.textContent.trim()==='Schritte').pop();
if(b){b.click();await new Promise(r=>setTimeout(r,700))}
const t=document.body.innerText+'\\nQuelle: '+location.href;
try{await navigator.clipboard.writeText(t)}catch{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();document.execCommand('copy');a.remove()}
alert(${JSON.stringify(done)})})()`)}`;
