import { PAGE_DATA, PAGE_FIELDS } from '@pentolino/recipe';

/** Diese Skripte laufen nur auf der Rezeptseite, die man selbst geöffnet hat. Sie rufen nichts ab und senden nichts. */

/** Wählt die genauere Ansicht „Schritte“, falls es sie gibt. Ergebnis: Knopf oder `undefined`. */
export const SHOW_STEPS = `(()=>{const b=[...document.querySelectorAll('button,a,span,div,p,label')].filter(e=>!e.children.length&&e.textContent.trim()==='Schritte').pop();if(b)b.click();return b})()`;

/**
 * Gewichte, Zeiten und Stufen für alle Portionsgrößen, falls die Seite sie im Speicher hat: eine Zeile, sonst leer.
 * Zu sehen ist auf der Seite immer nur eine Größe. Mitgenommen werden nur die Felder aus PAGE_FIELDS.
 */
export const PAGE_LINE = `(()=>{try{const v=[...document.querySelectorAll('*')].find(e=>e.__vue__),r=v.__vue__.$root.$store.state.createRecipe.recipe;return r.servingSizes.length?'\\n'+${JSON.stringify(PAGE_DATA)}+JSON.stringify({title:r.recipeInfo.title.value,sizes:r.servingSizes},${JSON.stringify(PAGE_FIELDS)}):''}catch{return''}})()`;
