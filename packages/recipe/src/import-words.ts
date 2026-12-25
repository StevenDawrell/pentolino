import type { Unit } from './types';

/**
 * Wörter je Sprache für den Textleser. Die Sprache wird einmal je Rezept erkannt (`detectLang`), danach gilt
 * nur noch die eine Tabelle. Deutsch hat eigene Muster in import-text.ts, weil dort Großschreibung und
 * zusammengesetzte Wörter tragen; hier stehen davon nur die Muster für den Aufbau der Seite.
 *
 * Alle Muster der anderen Sprachen laufen über gefalteten Text (`fold`): klein, ohne Akzente, gleich lang.
 */
export type ImportLang = 'de' | 'en' | 'fr' | 'it' | 'es';

/** Klein und ohne Akzente, Zeichen für Zeichen: Fundstellen gelten auch im Original. „œ“ und „½“ bleiben. */
export function fold(text: string): string {
  return text.replace(/[^\x00-\x7f]/g, (c) => {
    if (c === '’' || c === '‘' || c === 'ʼ' || c === '′') return "'";
    if (c === 'º' || c === '˚') return '°';
    if (c === '″' || c === '”') return '"';
    if (c === '⁄') return '/';
    const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return base.length === 1 ? base : c;
  }).replace(/[A-Z]+/g, (c) => c.toLowerCase());
}

// ---------- Aufbau der Seite ----------

export interface PageWords {
  lang: ImportLang;
  fold: (line: string) => string;
  ingredients: RegExp;
  steps: RegExp;
  stop: RegExp;
  meta: RegExp;
  /** Umschalter zwischen den Ansichten „Text“ und „Schritte“. */
  viewSwitch: RegExp;
  junk: RegExp;
  servings: RegExp;
  /** „12 Stück“ direkt unter „Zutaten“. */
  pieces: RegExp;
  titleLabel: RegExp;
  /** Überschriften, vor denen der Titel steht. */
  belowTitle: RegExp;
  group: RegExp;
  generalGroup: RegExp;
  equipment: RegExp;
  /** Kleine Wörter in Gruppennamen. */
  small: RegExp;
  /** „Zubereitung“ kann auch „Vorbereitungszeit“ heißen: Steht darunter nur eine Dauer, ist es keine Überschrift. */
  onlyDuration?: RegExp;
  labels: { title: string; servings: string; ingredients: string; steps: string; equipment: string; untitled: string };
}

const DE: PageWords = {
  lang: 'de',
  fold: (line) => line,
  ingredients: /^(zutaten|zutatenliste|ingredients|du brauchst|einkaufsliste)\s*:?$/i,
  steps: /^(anweisung|anweisungen|zubereitung|schritte|anleitung|so geht['’]?s|instructions|method|zubereitungsschritte)\s*:?$/i,
  stop: /^(nährwerte|nährwertangaben|rezensionen.*|kommentare|passende kollektionen|zur einkaufsliste hinzufügen|registriere.*|kurzbeschreibung|das könnte dir auch gefallen)\s*:?$/i,
  meta: /^(vorbereitung|fertig in|gesamtzeit|arbeitszeit|kochzeit|backzeit|schwierigkeit|einfach|mittel|schwer)(\s|:|\d|$)/i,
  viewSwitch: /^(Text|Schritte)$/i,
  /** Bedienelemente und Randtexte, die beim Kopieren ganzer Seiten mitkommen. */
  junk: /^(MC (compact|Koch-Team|Smart|Connect|Trend|Plus)|Monsieur Cuisine.*|Recipe Detail.*|Rezensionen.*|\(\s*\d+\s*\)|Rating \d.*|Rezept von.*|©.*|Zuletzt aktualisiert.*|Hohe Auflösung|Text|Schritte|Portionsgrößen|Allgemeine Zutaten|Zur Einkaufsliste.*|Registriere.*|Anmelden.*|Passende Kollektionen|Impressum|Nutzungsbedingungen|Datenschutz.*|Cookie.*|Drucken|Teilen|Waage)$|^[\W\d_]{0,3}$/i,
  servings: /(\d{1,3})\s*(?:Portionen|Portion|Personen|Pers\.|servings)|(?:ergibt|für)\s+(?:ca\.\s*)?(\d{1,3})\s*Stück/i,
  pieces: /^(\d{1,3}) Stück$/i,
  titleLabel: /^(titel|title|rezept)\s*:/i,
  belowTitle: /^(kurzbeschreibung|nährwerte)$/i,
  group: /^(für (den|die|das)\s.*|außerdem|zubehör):?$/i,
  generalGroup: /^allgemeine zutaten$/i,
  equipment: /zubehör|utensilien/i,
  small: /^(die|der|das|den|und|zum|zur|mit|von|für)$/,
  labels: { title: 'Titel', servings: 'Portionen', ingredients: 'Zutaten', steps: 'Zubereitung', equipment: 'Zubehör: ', untitled: 'Importiertes Rezept' },
};

/** Viele Rezeptseiten beschriften auch andere Sprachen englisch. */
const EN_INGREDIENTS = '(?:the )?ingredients?(?: list)?|shopping list|(?:what )?you(?: wi|\')ll need';
const EN_STEPS = 'instructions?|method|directions?|preparation|steps?|procedure|how to make(?: it)?|cooking (?:instructions|method)';
const EN_STOP = 'nutrition.*|reviews?(?: \\(.*)?|comments?(?: \\(.*)?|related recipes|you (?:may|might) also like.*|leave a (?:comment|reply)|did you make this.*|description';
/** „Ingredients (serves 4):“, „Ingrédients pour 4 personnes“ */
const heading = (words: string) => new RegExp(`^(?:${words})(?:\\s?\\([^)]{1,30}\\)|\\s(?:for|pour|per|para)\\s[^:]{1,40})?\\s?:?$`);
const line = (words: string) => new RegExp(`^(?:${words})\\s?:?$`);
/** Zeitangaben und Schwierigkeit im Kopf der Seite. Ein „Easy tomato soup“ ist dagegen ein Titel. */
const meta = (labels: string, difficulty: string) => new RegExp(`^(?:(?:${labels})(?:\\s?:|\\s?\\d|\\s(?:env|ca|about|circa)|$)|(?:${difficulty})$)`);
const JUNK = 'mc (?:compact|smart|connect|trend|plus|[a-z -]{1,20}team)|monsieur cuisine.*|recipe detail.*|\\(\\s?\\d+\\s?\\)|rating \\d.*|©.*|cookies?(?: .*)?|text|text(?:e|o)';
const junk = (words: string) => new RegExp(`^(?:${JUNK}|${words})$|^[^a-z]{0,3}$`);
const RANGE_END = '(?:\\s?(?:-|–|to|a|ou|o|or)\\s?\\d{1,3})?';

const EN: PageWords = {
  lang: 'en', fold,
  ingredients: heading(EN_INGREDIENTS),
  steps: heading(EN_STEPS),
  stop: line(EN_STOP),
  meta: meta('prep(?:aration)?(?: time)?|cook(?:ing)?(?: time)?|total(?: time)?|active(?: time)?|ready in|time|difficulty|level', 'easy|medium|moderate|hard|difficult|advanced'),
  viewSwitch: /^(?:text|steps)$/,
  junk: junk('reviews?.*|recipe (?:by|from).*|last updated.*|high resolution|steps|portion sizes?|serving sizes?|general ingredients|add to shopping list.*|sign (?:in|up).*|log ?in.*|register.*|imprint|terms.*|privacy.*|print.*|share.*|save.*|pin.*|jump to.*|scales?'),
  servings: new RegExp(`(\\d{1,3})${RANGE_END}\\s?(?:servings?|portions?|people|persons?)(?![a-z])(?!\\s(?:of|each)\\b)|\\b(?:serves|servings?|yields?|makes|feeds|portions)\\s?:?\\s?(?:about |approx\\.? |around )?(\\d{1,3})(?![\\d.,/])(?!\\s?(?:g|ml|min|cm)\\b)`),
  pieces: /^(\d{1,3}) (?:pieces?|pcs?)$/,
  titleLabel: /^(?:title|recipe)\s?:/,
  belowTitle: /^(?:description|nutrition)$/,
  group: /^for (?:the|a) .{2,40}$|^(?:equipment|accessories|utensils|you(?: wi|')ll also need|also|garnish|topping)$/,
  generalGroup: /^general ingredients$/,
  equipment: /equipment|accessor|utensil/,
  small: /^(?:the|a|an|of|and|for|with|to)$/,
  onlyDuration: /^\d[\d\s:]{0,5}(?:h|hrs?|hours?|m|mins?|minutes?)\b[^a-z]{0,3}(?:\d+\s?(?:mins?|minutes?)?)?\.?$/,
  labels: { title: 'Title', servings: 'servings', ingredients: 'Ingredients', steps: 'Method', equipment: 'Accessories: ', untitled: 'Imported recipe' },
};

const FR: PageWords = {
  lang: 'fr', fold,
  ingredients: heading(`(?:les |liste des )?ingredients?|il (?:te|vous) faut|liste de courses|${EN_INGREDIENTS}`),
  steps: heading(`(?:la )?preparation(?: de la recette)?|(?:les )?etapes?(?: de (?:la )?preparation)?|realisation|deroulement|mode operatoire|marche a suivre|${EN_STEPS}`),
  stop: line(`valeurs? nutritionnelles?.*|commentaires?.*|avis.*|vous aimerez aussi.*|tu aimeras aussi.*|recettes similaires|${EN_STOP}`),
  meta: meta('(?:temps (?:de )?)?(?:preparation|cuisson|repos|total)|temps|pret en|duree(?: totale)?|difficulte|niveau', 'facile|tres facile|moyen(?:ne)?|difficile'),
  viewSwitch: /^(?:texte?|etapes)$/,
  junk: junk('avis.*|derniere mise a jour.*|haute resolution|etapes|ingredients generaux|ajouter a la liste.*|se connecter.*|connexion.*|s\'inscrire.*|mentions legales|conditions.*|protection des donnees.*|confidentialite.*|imprimer.*|partager.*|enregistrer.*|balance'),
  servings: new RegExp(`(\\d{1,3})${RANGE_END}\\s?(?:personnes?|pers\\.?|portions?|parts|convives|couverts)(?![a-z])(?!\\sd(?:e|'|u)\\b)|\\b(?:servings?|portions|personnes|parts|nombre de (?:portions|personnes)|rendement|pour)\\s?:\\s?(\\d{1,3})(?![\\d.,/])(?!\\s?(?:g|ml|min|h|cm)\\b)`),
  pieces: /^(\d{1,3}) (?:pieces?|unites?)$/,
  titleLabel: /^(?:titre|recette|title|recipe)\s?:/,
  belowTitle: /^(?:description|presentation|valeurs nutritionnelles)$/,
  group: /^pour (?:la|le|les|l'|un|une)\s?.{2,40}$|^(?:accessoires|ustensiles|materiel|garniture|en plus)$/,
  generalGroup: /^ingredients generaux$/,
  equipment: /accessoire|ustensile|materiel/,
  small: /^(?:la|le|les|de|du|des|et|a|au|aux|pour|en|un|une)$/,
  onlyDuration: /^\d[\d\s:]{0,5}(?:h|heures?|mn|mins?|minutes?)\b[^a-z]{0,3}(?:\d+\s?(?:mn|mins?|minutes?)?)?\.?$/,
  labels: { title: 'Titre', servings: 'portions', ingredients: 'Ingrédients', steps: 'Préparation', equipment: 'Accessoires : ', untitled: 'Recette importée' },
};

const IT: PageWords = {
  lang: 'it', fold,
  ingredients: heading(`(?:gli |lista degli )?ingredienti|(?:lista della spesa)|occorrente|cosa (?:ti )?serve|${EN_INGREDIENTS}`),
  steps: heading(`(?:la )?preparazione|procedimento|esecuzione|istruzioni|svolgimento|passaggi|passi|come (?:si prepara|preparare|si fa)|${EN_STEPS}`),
  stop: line(`valori nutrizionali.*|commenti?.*|recensioni.*|ricette (?:correlate|simili)|potrebbe(?:ro)? (?:interessart|piacert).*|${EN_STOP}`),
  meta: meta('(?:tempo (?:di )?)?(?:preparazione|cottura|riposo|totale)|tempo|pront[oa] in|durata|difficolta|livello', 'facile|molto facile|media|medio|difficile'),
  viewSwitch: /^(?:testo|text|passaggi|passi)$/,
  junk: junk('testo|recensioni.*|ultimo aggiornamento.*|alta risoluzione|passaggi|passi|ingredienti generali|aggiungi alla lista.*|accedi.*|registrati.*|note legali|condizioni.*|privacy.*|stampa.*|condividi.*|salva.*|bilancia'),
  servings: new RegExp(`(\\d{1,3})${RANGE_END}\\s?(?:porzion[ei]|person[ae]|pers\\.?|commensali|coperti)(?![a-z])(?!\\sd(?:i|')\\b)|\\b(?:servings?|porzioni|persone|dosi(?: per)?)\\s?:?\\s?(\\d{1,3})(?![\\d.,/])(?!\\s?(?:g|ml|min|h|cm|ore|or[ae])\\b)`),
  pieces: /^(\d{1,3}) pezz[io]$/,
  titleLabel: /^(?:titolo|ricetta|title|recipe)\s?:/,
  belowTitle: /^(?:descrizione|presentazione|valori nutrizionali)$/,
  group: /^per (?:il|lo|la|i|gli|le|l'|un|una)\s?.{2,40}$|^(?:accessori|utensili|attrezzatura|inoltre|guarnizione)$/,
  generalGroup: /^ingredienti generali$/,
  equipment: /accessori|utensili|attrezzatura/,
  small: /^(?:il|lo|la|i|gli|le|di|del|della|dei|e|con|per|un|una|al|alla)$/,
  onlyDuration: /^\d[\d\s:]{0,5}(?:h|or[ae]|mins?|minut[io])\b[^a-z]{0,3}(?:\d+\s?(?:mins?|minut[io])?)?\.?$/,
  labels: { title: 'Titolo', servings: 'porzioni', ingredients: 'Ingredienti', steps: 'Preparazione', equipment: 'Accessori: ', untitled: 'Ricetta importata' },
};

const ES: PageWords = {
  lang: 'es', fold,
  ingredients: heading(`(?:los |lista de )?ingredientes|lista de la compra|(?:que )?necesitas|${EN_INGREDIENTS}`),
  steps: heading(`(?:la )?preparacion|elaboracion|instrucciones|procedimiento|modo de (?:preparacion|preparar(?:lo)?|hacerlo)|pasos(?: a seguir)?|como (?:se hace|hacerl[oa]|preparar(?:l[oa])?)|${EN_STEPS}`),
  stop: line(`(?:informacion|valor(?:es)?) nutricional(?:es)?.*|comentarios?.*|resenas?.*|opiniones.*|recetas (?:relacionadas|similares)|tambien te puede .*|${EN_STOP}`),
  meta: meta('(?:tiempo (?:de )?)?(?:preparacion|coccion|reposo|total|elaboracion)|tiempo|list[oa] en|duracion|dificultad|nivel', 'facil|muy facil|media|medio|dificil'),
  viewSwitch: /^(?:texto?|pasos)$/,
  junk: junk('resenas?.*|ultima actualizacion.*|alta resolucion|pasos|ingredientes generales|anadir a la lista.*|iniciar sesion.*|registrate.*|registrarse.*|aviso legal|condiciones.*|proteccion de datos.*|privacidad.*|imprimir.*|compartir.*|guardar.*|balanza'),
  servings: new RegExp(`(\\d{1,3})${RANGE_END}\\s?(?:raciones|racion|porciones|porcion|personas?|pers\\.?|comensales)(?![a-z])(?!\\sde\\b)|\\b(?:servings?|raciones|porciones|personas|comensales)\\s?:?\\s?(\\d{1,3})(?![\\d.,/])(?!\\s?(?:g|ml|min|h|cm)\\b)`),
  pieces: /^(\d{1,3}) (?:piezas?|unidad(?:es)?|uds?\.?)$/,
  titleLabel: /^(?:titulo|receta|title|recipe)\s?:/,
  belowTitle: /^(?:descripcion|presentacion|informacion nutricional)$/,
  group: /^para (?:el|la|los|las|un|una)\s.{2,40}$|^(?:accesorios|utensilios|ademas|guarnicion)$/,
  generalGroup: /^ingredientes generales$/,
  equipment: /accesorio|utensilio/,
  small: /^(?:el|la|los|las|de|del|y|con|para|un|una|al)$/,
  onlyDuration: /^\d[\d\s:]{0,5}(?:h|horas?|mins?|minutos?)\b[^a-z]{0,3}(?:\d+\s?(?:mins?|minutos?)?)?\.?$/,
  labels: { title: 'Título', servings: 'raciones', ingredients: 'Ingredientes', steps: 'Preparación', equipment: 'Accesorios: ', untitled: 'Receta importada' },
};

export const PAGE: Record<ImportLang, PageWords> = { de: DE, en: EN, fr: FR, it: IT, es: ES };

// ---------- Mengen ----------

export interface AmountWords {
  /** Längere Wörter zuerst, sonst gewinnt „l“ gegen „lb“. */
  units: [string, Unit, number][];
  /** Zählbare Packungen und Stücke: werden „Stück“, das Wort bleibt am Namen. */
  counts: string;
  /** Hohlmaße ohne eindeutiges Gewicht. Sie werden nicht umgerechnet, sondern gemeldet. */
  volumes: RegExp;
  /** „gehäuft“, „gestrichen“ rund um die Einheit; kommt in den Hinweis. */
  heaped: string;
  /** „of“, „de“, „d'“ zwischen Einheit und Zutat. */
  of: string;
  /** Bestimmte Artikel: „100 ml of the cooking water“ meint etwas, das schon da ist. */
  definite: string;
  /** Zahlwörter. */
  numbers: Record<string, number>;
  range: string;
  toTaste: string;
  /** „ohne Zahl davor“: „einige Zweige“ */
  some: string;
  knifeTip: [RegExp, string];
}

const METRIC: [string, Unit, number][] = [['kg', 'g', 1000], ['ml', 'ml', 1], ['cl', 'ml', 10], ['dl', 'ml', 100]];
const OUNCE = 28.35;
const POUND = 453.6;

export const AMOUNT: Record<Exclude<ImportLang, 'de'>, AmountWords> = {
  en: {
    units: [
      ...METRIC, ['kilos?|kilograms?|kgs', 'g', 1000], ['millilit(?:er|re)s?|mls', 'ml', 1], ['lit(?:er|re)s?|ltr|l', 'ml', 1000], ['grams?|grammes?|gms?|gr|g', 'g', 1],
      ['tablespoon(?:ful)?s?|tbsps?|tblsps?|tbs', 'tbsp', 1], ['teaspoon(?:ful)?s?|tsps?', 'tsp', 1], ['pinch(?:es)?', 'pinch', 1],
      ['pounds?|lbs?', 'g', POUND], ['ounces?|oz', 'g', OUNCE],
    ],
    counts: 'fl\\.?\\s?oz|fluid ounces?|cups?|cloves?|cans?|tins?|jars?|bunch(?:es)?|slices?|sprigs?|stalks?|sticks?|packets?|packages?|packs?|pkg|sachets?|handfuls?|knobs?|heads?|pints?|quarts?|gallons?|dash(?:es)?|splash(?:es)?|drops?|glass(?:es)?|cubes?|rashers?|bags?|boxes|box|bottles?|sheets?|pieces?|pcs?|dessertspoons?|spoon(?:ful)?s?|leaves',
    volumes: /^(?:cups?|fl\.?\s?oz|fluid ounces?|pints?|quarts?|gallons?|glass(?:es)?|spoon(?:ful)?s?|dessertspoons?)$/,
    heaped: 'heaped|heaping|level|rounded|scant|generous|large|small',
    of: 'of', definite: 'the|this|that|your',
    numbers: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, half: 0.5, 'half a': 0.5, 'half an': 0.5 },
    range: 'to|or',
    toTaste: 'to taste|as needed|if needed|as required|optional|for serving|to serve|for garnish(?:ing)?|to garnish|for (?:the )?(?:greasing|dusting|sprinkling|frying|topping)|a little|some',
    some: 'some|a few|a little|a drizzle of|a splash of',
    knifeTip: [/^knife tip/, 'knife tip'],
  },
  fr: {
    units: [
      ...METRIC, ['kilos?|kilogrammes?', 'g', 1000], ['millilitres?', 'ml', 1], ['centilitres?', 'ml', 10], ['decilitres?', 'ml', 100], ['litres?|l', 'ml', 1000], ['grammes?|gr|g', 'g', 1],
      ["(?:cuill(?:ere|eree)s?|cuil|c)\\.?\\s?(?:a\\.?\\s?|)(?:soupe|s)(?![a-z])\\.?|cas|cs", 'tbsp', 1],
      ["(?:cuill(?:ere|eree)s?|cuil|c)\\.?\\s?(?:a\\.?\\s?|)(?:cafe|the|c)(?![a-z])\\.?|cac|cc", 'tsp', 1],
      ['pincees?|pointes? de couteau', 'pinch', 1],
    ],
    counts: 'gousses?|boites?|conserves?|tasses?|verres?|sachets?|paquets?|bottes?|bouquets?|branches?|brins?|feuilles?|tranches?|poignees?|pots?|briques?|briquettes?|cubes?|noix|noisettes?|tiges?|filets?|traits?|gouttes?|morceaux|morceau|batons?|rondelles?|bulbes?|tetes?|rouleaux?|bocal|bocaux|cuilleres? a dessert|cuilleres?|pieces?',
    volumes: /^(?:tasses?|verres?|cuilleres? a dessert|cuilleres?|pots?)$/,
    heaped: 'rases?|bombees?|pleines?|bien remplies?|grandes?|petites?|grosses?|belles?|bonnes?',
    of: "de|d'|du|des", definite: "la|le|les|l'|cette|ce|cet|votre|notre",
    numbers: { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, demi: 0.5, 'une demi': 0.5, 'un demi': 0.5, 'une demie': 0.5 },
    range: 'a|ou',
    toTaste: "a volonte|selon (?:le |votre |ton )?gout|au gout|facultati(?:f|ve)|optionnel(?:le)?|pour (?:servir|decorer|la decoration|la garniture|garnir|graisser|le moule|la cuisson)|si besoin|qs|q\\.s\\.|un peu d(?:e|')",
    some: "quelques|un peu d(?:e|')|un filet d(?:e|')|du|de la|des|de l'",
    knifeTip: [/^pointe/, 'pointe de couteau'],
  },
  it: {
    units: [
      ...METRIC, ['chilogramm[oi]|chil[oi]|kilo', 'g', 1000], ['millilitr[oi]', 'ml', 1], ['decilitr[oi]', 'ml', 100], ['litr[oi]|lt|l', 'ml', 1000], ['ett[oi]|hg', 'g', 100], ['gramm[oi]|gr|g', 'g', 1],
      ['cucchiain[oi](?: da (?:te|caffe))?|cucchiai(?:o)? da (?:te|caffe)|c\\.?in[oi]', 'tsp', 1], ['cucchiai(?:o)?(?: da (?:tavola|minestra|cucina))?|cucch', 'tbsp', 1],
      ['pizzic(?:o|hi)|prese?|punt[ae] di coltello', 'pinch', 1],
    ],
    counts: 'spicchi(?:o)?|scatol[ae]|lattin[ae]|barattol[oi]|tazz[ae]|tazzin[ae]|bicchier[ei]|bicchierin[oi]|bustin[ae]|confezion[ei]|vasett[oi]|mazzett[oi]|mazz[oi]|ciuff[oi]|fogli(?:a|e)|fett[ae]|cost[ae]|coste|gamb[oi]|ramett[oi]|ram[oi]|manciat[ae]|noc[ei]|cubett[oi]|panett[oi]|fil[oi]|gocc[ei]|goccia|test[ae]|rotol[oi]|pezz[oi]|brick|bricchett[oi]|pacch(?:i|etto|etti)|pacco',
    volumes: /^(?:tazz[ae]|tazzin[ae]|bicchier[ei]|bicchierin[oi]|vasett[oi])$/,
    heaped: 'ras[oi]|colm[oi]|pien[oi]|abbondant[ei]|scars[oi]|grand[ei]|piccol[oi]',
    of: "di|d'|del|dello|della|dell'|dei|degli|delle", definite: "il|lo|la|i|gli|le|l'",
    numbers: { un: 1, uno: 1, una: 1, "un'": 1, due: 2, tre: 3, quattro: 4, mezzo: 0.5, mezza: 0.5 },
    range: 'a|o|oppure',
    toTaste: "q\\.?\\s?b\\.?|quanto basta|a piacere|a gusto|facoltativ[oaie]|opzional[ei]|per (?:servire|guarnire|decorare|ungere|la teglia|lo stampo|spolverare)|se (?:necessario|serve)|un po' d(?:i|')|un po d(?:i|')",
    some: "qualche|alcun[ie]|un po' d(?:i|')|un filo d(?:i|')|dell[ao]|del|dei|delle|degli|dell'",
    knifeTip: [/^punt/, 'punta di coltello'],
  },
  es: {
    units: [
      ...METRIC, ['kilogramos?|kilos?', 'g', 1000], ['mililitros?|cc', 'ml', 1], ['centilitros?', 'ml', 10], ['decilitros?', 'ml', 100], ['litros?|lt|l', 'ml', 1000], ['gramos?|grs?|g', 'g', 1],
      ['cucharaditas?(?: (?:de )?(?:cafe|te|postre))?|cditas?|cdtas?|cucharas? de (?:cafe|te)', 'tsp', 1], ['cucharadas?(?: (?:soperas?|de sopa))|cucharadas?(?! (?:de )?(?:postre|cafe|te)\\b)|cdas?|cs', 'tbsp', 1],
      ['pizcas?|pellizcos?|puntas? de cuchillo', 'pinch', 1],
    ],
    counts: 'dientes?|latas?|botes?|tazas?|tacitas?|vasos?|vasitos?|sobres?|paquetes?|ramitas?|ramas?|hojas?|lonchas?|rebanadas?|rodajas?|punados?|manojos?|trozos?|chorros?|chorritos?|tarros?|bricks?|cubitos?|pastillas?|cucharadas? (?:de )?(?:postre|cafe|te)|cucharas?|copas?|copitas?|cabezas?|tallos?|gotas?|tiras?|laminas?|nuez|piezas?|unidad(?:es)?|uds?',
    volumes: /^(?:tazas?|tacitas?|vasos?|vasitos?|copas?|copitas?|cucharas?|cucharadas? .*)$/,
    heaped: 'rasas?|colmadas?|llenas?|bien llenas?|grandes?|pequen[oa]s?|buen[oa]?s?|generos[oa]s?',
    of: 'de|del', definite: 'el|la|los|las|este|esta|tu|su',
    numbers: { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, medio: 0.5, media: 0.5 },
    range: 'a|o',
    toTaste: 'al gusto|a gusto|c\\.\\s?s\\.|cantidad suficiente|opcional(?:es)?|para (?:servir|decorar|adornar|engrasar|el molde|espolvorear|freir|acompanar)|si (?:es necesario|hace falta)|un poco de',
    some: 'algun[oa]s?|un[oa]s|un poco de|un chorrito de|un chorro de',
    knifeTip: [/^punta/, 'punta de cuchillo'],
  },
};

// ---------- Schritte ----------

type Kind = 'chop' | 'mix' | 'blend' | 'saute' | 'knead';

export interface StepWords {
  // Einstellungen
  sec: string; min: string; hour: string;
  /** Dauer ohne Ziffer. */
  halfHour: string;
  /** Zahlwort vor einer Zeiteinheit: „a minute“. */
  one: string;
  /** 10' und 5'' für Minuten und Sekunden, nur wo das üblich ist (nicht im Englischen, dort sind es Zoll). */
  primes: boolean;
  speed: string;
  /** Zwischen zwei Stufen: „speed 4 to 6“, und davor: „velocità da 4 a 6“. */
  to: string; from: string;
  degrees: string;
  reverse: string; forward: string;
  /** Teigstufe ohne Zahl. */
  dough: string;
  /** Sanftrührstufe mit eigenem Namen, und das kurze Wort, das nur hinter „/“ gilt. */
  gentle: string; gentleShort: string;
  /** „Anbrat-Taste“, „fonction vapeur“ */
  button: string;
  /** Bindewörter und Artikel zwischen den Werten. */
  join: string;
  /** Steht das vor einer Zeit, ist sie keine Laufzeit: „after 10 minutes“. */
  notDuration: RegExp;
  stepUp: RegExp;
  /** „im nächsten Schritt“ */
  next: RegExp;
  // Tätigkeiten
  verbs: [RegExp, Kind][];
  /** Varoma nur als Hitze: einkochen, anbraten. */
  heat: RegExp;
  /** Geht nicht ohne Temperatur. Fehlt sie, ist der Schritt nicht verstanden. */
  heating: RegExp;
  /** „dann“: Was davor steht, gehört nicht zum Programm danach. */
  then: RegExp;
  cupOff: RegExp; cupOn: RegExp;
  elsewhere: RegExp;
  rest: RegExp;
  cooking: RegExp;
  add: RegExp;
  season: RegExp;
  serve: RegExp;
  /** Umfüllen, Leeren des Topfs, „aus dem Topf nehmen“. */
  move: RegExp;
  /** „put“ und „divide“ räumen den Topf nur, wenn Teig, Masse oder Soße gemeint ist. */
  put: RegExp;
  clean: RegExp; outOf: RegExp; notClean: RegExp;
  partial: RegExp;
  // Orte
  prep: string; article: string; indefinite: string;
  steamer: string; basket: string; bowl: string; aside: string;
  // Zutaten im Text
  everything: RegExp; allIngredients: RegExp; except: RegExp; spices: RegExp;
  remainingBefore: RegExp; remainingAfter: RegExp;
  fractions: [RegExp, number][];
  someOf: RegExp;
  /** „add the milk to the flour“: Das Mehl ist schon drin. */
  destination: RegExp;
  /** Kopfwort zuerst („huile d'olive“) oder zuletzt („olive oil“). */
  headFirst: boolean;
  /** Ab hier beschreibt der Name nur noch: „tomatoes in juice“. */
  nameEnd: RegExp;
  /** Verbinden zwei Zutaten oder beginnen einen neuen Satzteil. */
  breaks: Set<string>;
  /** Füllwörter innerhalb eines Namens. */
  fillers: Set<string>;
  /** Eigenschaften: allein kein Hinweis auf eine Zutat. */
  adjectives: Set<string>;
  /** Teile, hinter denen die Zutat steht: „chicken breast“ heißt im Text oft nur „chicken“. */
  parts: Set<string>;
  /** Sammelwörter: „the vegetables“ meint nicht die Gemüsebrühe. */
  vague: Set<string>;
  /** Gehört in den Topf, nie in den Dampfgaraufsatz. */
  liquid: RegExp;
  /** „unto d'olio“: Einfetten ist kein Hineingeben. */
  greased: RegExp;
  /** Kein Lebensmittel, das man abwiegt. */
  notFood: RegExp;
  /** Verben, die eine Zutat nennen: „saler“. */
  verbNouns: Record<string, string[]>;
  stem: (word: string) => string;
  // Satzbau
  abbreviation: RegExp;
  listPrefix: RegExp;
  tip: RegExp; tipInline: RegExp;
  // Ansicht „Schritte“
  /** Zeile mit einem Programmnamen. Belegt sind sie aus den Anleitungen der Schwestergeräte (en, fr, es) und den Bezeichnungen der App. */
  programs: [RegExp, 'anbrat' | 'dampfgar' | 'knet' | 'turbo'][];
  scale: RegExp;
  /** Wörtliche Übersetzung von „Manuelles Kochen“, nicht belegt. Dient nur dazu, fehlende Werte zu bemerken. */
  manual: RegExp;
  left: RegExp; right: RegExp;
}

const set = (words: string) => new Set(words.split(' '));
const stemOr = (word: string, short: string) => (short.length >= 2 ? short : word);

/** Programme, die auf dem Gerät und im Fließtext gleich heißen. */
export const programOf = (text: string): 'anbrat' | 'dampfgar' | 'knet' | 'turbo' =>
  /turbo/.test(text) ? 'turbo' : /steam|vap/.test(text) ? 'dampfgar' : /dough|knead|petri|malax|impast|spiga|amas|espiga/.test(text) ? 'knet' : 'anbrat';

export const STEP: Record<Exclude<ImportLang, 'de'>, StepWords> = {
  en: {
    sec: 'seconds?|secs?|s', min: 'minutes?|mins?', hour: 'hours?|hrs?|h', halfHour: 'half an hour', one: 'an?|one', primes: false,
    speed: 'speed(?: setting| level)?', to: 'to', from: 'from', degrees: 'degrees?(?: c(?:elsius)?)?',
    reverse: '(?:in |on )?reverse(?: blade)?(?: direction| operation| mode| rotation| spin)?|(?:anti|counter)[- ]?clockwise(?: rotation| operation| direction)?|left(?:-hand)? rotation', forward: 'clockwise(?: rotation| operation)?|right(?:-hand)? rotation',
    dough: '(?:dough|kneading|knead) (?:mode|setting|function|speed)|speed dough|dough kneading', gentle: 'speed (?:spoon|soft)|spoon speed|(?:gentle|soft) stir(?:ring)?(?: setting| speed)?|stirring (?:setting|speed)', gentleShort: 'spoon|soft|stir',
    button: '(?:dough|dough kneading|kneading|knead|steaming|steam|sauteing|saute|browning|turbo) (?:button|mode|function|program(?:me)?|setting|key)',
    join: 'at|on|for|with|and|in|the|a', notDuration: /(?:after|every|last|another|further|within|first|final|before|extra)\s$/,
    stepUp: /(?:(?:gradual|slow|progressive)ly|step by step|little by little|bit by bit)[^.]{0,60}?(?:to|up to|until)\s(?:speed\s(?:setting\s)?)?(\d{1,2})\b|(?:increas|rais|turn|ramp)[a-z]{0,4}\s[^.]{0,40}?(?:to|up to|until)\s(?:speed\s(?:setting\s)?)?(\d{1,2})\s?[,)]?\s?(?:(?:gradual|slow|progressive)ly|step by step|little by little|bit by bit)/,
    next: /\bnext\b/,
    verbs: [
      [/^(?:chop|chopping|mince|grate|shred|grind|mill|crush|pulveri[sz]e|crumble|process)$/, 'chop'], [/^(?:blend|blending|puree|pureeing|blitz|whizz|liquidi[sz]e|emulsify)$/, 'blend'],
      [/^(?:mix|mixing|stir|stirring|whisk|whip|beat|combine|cream|fold)$/, 'mix'], [/^(?:saute|sauteing|fry|frying|brown|sweat|toast|roast|sear|soften)$/, 'saute'], [/^knead(?:ing)?$/, 'knead'],
    ],
    heat: /\b(?:reduc(?:e|ing)|thicken|boil down|saute|fry|frying|sweat|brown(?! (?:rice|sugar|bread|lentil))|carameli[sz]e|sear|soften)/,
    heating: /\b(?:cook|simmer|boil|steam|saute|fry|heat|warm|melt|braise|poach|bring to)\b/, then: /\b(?:then|afterwards|meanwhile|next)\b/,
    cupOff: /without (?:the )?(?:inserted )?measuring (?:cup|beaker)|(?:remov(?:e|ing)|tak(?:e|ing) (?:off|out)) (?:the )?measuring (?:cup|beaker)|(?:instead|in place) of (?:the )?measuring (?:cup|beaker)|measuring (?:cup|beaker) (?:removed|off)/,
    cupOn: /(?:with|insert(?:ing)?|put(?:ting)? on) (?:the )?(?:inserted )?measuring (?:cup|beaker)|measuring (?:cup|beaker) (?:in place|inserted|on)\b/,
    elsewhere: /\b(?:oven|(?:sauce|frying )?pans?|skillet|wok|grill(?:ed|ing)?|broil(?:er)?|hob|stove(?:top)?|microwaved?|air ?fry(?:er)?|bbq|barbecue|griddle|toaster|bak(?:e|ed)|baking(?! (?:powder|soda|paper|parchment))|roasting|casserole|kettle|waffle iron|(?:large|big|separate|medium|small|another|a) (?:heavy |deep )?pot)\b/,
    rest: /\b(?:rest(?:ing|ed)?|stand(?:ing)?|chill(?:ed|ing)?|refrigerat\w*|fridge|freez\w*|cool(?:ing)?|marinat\w*|soak(?:ing|ed)?|prov(?:e|ing)|proof|rise|risen|rising|infuse|steep|set aside|leave (?:it |them |the \w+ )?(?:for|to (?:stand|rest|cool|rise|prove|soak|set|chill))|to set|let sit)\b/,
    cooking: /\b(?:simmer|cook|boil|fry|saut|blend|steam|knead|stir|mix|puree|whisk|sweat|braise|poach|reduce|chop|warm|heat|thicken|whip|beat|blitz|grind)/,
    add: /\b(?:add(?:ing)?|place|put|pour|tip|weigh(?: in| out)?|insert|stir in|mix in|fold in|whisk in|crumble|drop|transfer|arrange|lay|layer|throw|pop|sift|return|combine|distribute|spread|sprinkle|drizzle|squeeze|crack|load|fill)\b/,
    season: /\bseason(?:ing)?\b/, serve: /\b(?:serv(?:e|ing)|garnish|decorate|sprinkled? with|top(?:ped)? with|dust(?:ed)? with|drizzled? with|scatter(?:ed)?)\b/,
    move: /\b(?:transfer|decant|pour|tip|turn out|scrape|spoon|empty|ladle)\b/, put: /\b(?:put|place|divide|spread)\b/, clean: /\b(?:empty|clean|rinse|wash|wipe)\b/, outOf: /\b(?:remove|take|tip|pour|scrape|spoon|empty)\b[^.]{0,40}\b(?:from|out of) (?:the )?/, notClean: /\b(?:without|no need to|do not|don't|need not)\b/,
    partial: /\b(?:half|third|quarter|some|a little|part of|a few|one portion|\d+\s?(?:g|ml|tbsp|tsp|cups?|tablespoons?|ladles?))\b/,
    prep: 'into|in|to|onto|on|inside|over|fill', article: 'the|your|each|its', indefinite: 'an?|another|separate|different',
    steamer: '(?:lower |upper )?varoma(?: dish| tray| steamer)?|(?:deep |shallow )?steam(?:er|ing) (?:attachment|basket|insert|tray|dish|pot)|steamer', basket: '(?:simmering|cooking|internal|blade) (?:basket|insert)|basket',
    bowl: '(?:mixing|mixer|blender|blending|processor|thermomix|machine) (?:bowl|jug|jar|container)|blender|thermomix|machine|food processor',
    aside: 'bowls?|jugs?|glass(?:es)?|moulds?|molds?|plates?|platter|dish(?:es)?|trays?|tins?|jars?|ramekins?|containers?|(?:sauce)?pans?|pot|skillet|worktop|(?:work|floured) ?surface|board|casserole|thermal server|thermoserver',
    everything: /\beverything\b/, allIngredients: /\ball (?:of )?(?:the |your )?(?:other |remaining )?ingredients\b|\b(?:the )?(?:remaining|other|rest of the) ingredients\b/,
    except: /\b(?:except(?: for)?|apart from|but not|excluding|other than)\b/, spices: /\bspices\b/,
    remainingBefore: /\b(?:remaining|rest of(?: the)?|other half of(?: the)?|leftover)\s(?:[a-z]+\s)?$/, remainingAfter: /^\s(?:left over|leftover)\b/,
    fractions: [[/\bhalf(?: of)?(?: the| your)?\s(?:[a-z]+\s)?$/, 0.5], [/\btwo thirds(?: of)?(?: the)?\s(?:[a-z]+\s)?$/, 2 / 3], [/\b(?:a|one) third(?: of)?(?: the)?\s(?:[a-z]+\s)?$/, 1 / 3], [/\b(?:a|one) quarter(?: of)?(?: the)?\s(?:[a-z]+\s)?$/, 0.25]],
    someOf: /\b(?:some|part|a little|a bit|most|a few) of (?:the |your )?(?:[a-z]+\s)?$/, destination: /\b(?:to|over|onto|into|with) (?:the )?(?:[a-z]+\s)?$/,
    headFirst: false, nameEnd: /\s(?:in|with|without|for|from|or|at|to|plus|about|approx|cut|if)\s.*$/,
    breaks: set('and with to into in onto on over from then until or for plus while'), fillers: set('the a an of some your all both'),
    adjectives: set('fresh dried red white green black yellow brown sweet hot cold warm whole ground plain light dark double single large small medium finely roughly freshly coarsely chopped sliced diced grated minced crushed peeled melted softened soft cooked raw frozen tinned canned ripe extra virgin unsalted salted smoked strong self raising purpose thick thin low fat free range organic good quality big heavy sour boiling lukewarm cubed quartered halved rinsed drained boneless skinless toasted shredded rolled baby long short grain'),
    parts: set('breast breasts fillet fillets thigh thighs leg legs loin mince seed seeds kernels steak chops florets'),
    vague: set('vegetable vegetables veg meat fruit mixture powder sauce paste seed seeds stock juice breast fillet'),
    liquid: /\b(?:water|stock|broth|milk|wine)\b/, greased: /\b(?:greas(?:e|ed|ing)|brush(?:ed)?|coat(?:ed)?)\b[^.,]{0,40}$/,
    notFood: /^(?:mixture|dough|batter|sauce|soup|mix|liquid|cooking|portion|piece|slice|batch|time|minute|second|reserved|it|them|puree|contents)/,
    verbNouns: { salt: ['salt'] },
    stem: (w) => {
      const s = w.replace(/leaves$/, 'leaf').replace(/halves$/, 'half').replace(/loaves$/, 'loaf').replace(/ies$/, 'y').replace(/(ch|sh|x|ss|o)es$/, '$1').replace(/([^su])s$/, '$1');
      return stemOr(w, s);
    },
    abbreviation: /(?:^|[\s/])(?:approx|ca|min|mins|sec|secs|hr|hrs|tbsp|tsp|oz|lb|lbs|e\.g|i\.e|no|temp|incl|max|g|ml)\.$/i, listPrefix: /^(?:step\s?\d{1,2}\s?[:.)-]?|\d{1,2}\s?[.):]|[-•*·▢☐□–])\s*/i,
    tip: /^(?:chef'?s? |cook'?s? |our )?(?:tips?|notes?|hints?|variations?|serving suggestions?)(?: \d)?\s?(?::|$)/, tipInline: /\s(?:TIPS?|NOTES?)\b\s?:?\s/,
    programs: [[/^(?:dough )?knead(?:ing)?$/, 'knet'], [/^steam(?:ing)?$/, 'dampfgar'], [/^(?:browning|saute(?:ing)?)$/, 'anbrat'], [/^turbo$/, 'turbo']],
    scale: /^scales?$/, manual: /^manual cooking$/, left: /^(?:left|reverse|(?:anti|counter)-?clockwise)(?: rotation)?$/, right: /^(?:right|clockwise)(?: rotation)?$/,
  },
  fr: {
    sec: 'secondes?|sec|s', min: 'minutes?|mins?|mn', hour: 'heures?|h', halfHour: 'une demi[- ]heure', one: 'une?', primes: true,
    speed: 'vitesse|vit\\.?', to: 'a|jusqu\'a', from: 'de', degrees: 'degres?(?: c(?:elsius)?)?',
    reverse: '(?:en |dans le )?sens (?:inverse(?: des aiguilles d\'une montre)?|antihoraire|contraire)|(?:rotation|marche) (?:a|vers la) gauche|(?:rotation|marche) inversee?|marche arriere', forward: '(?:en |dans le )?sens (?:horaire|normal)|(?:rotation|marche) (?:a|vers la) droite',
    dough: '(?:vitesse |fonction |mode |programme )?(?:petrin|petrissage|malaxage|epi)|(?:fonction|mode) (?:petrir|malaxer)', gentle: '(?:vitesse|fonction|mode) (?:cuillere|mijotage|mijoteuse|melange doux)', gentleShort: 'cuillere|mijotage|soft',
    button: '(?:touche|bouton|mode|fonction|programme) (?:de )?[«"]?\\s?(?:cuisson )?(?:(?:a la )?vapeur|rissoler|rissolage|saisir|malaxer|petrin|petrir|petrissage|turbo)(?:\\s?[»"])?',
    join: 'a|au|en|pendant|avec|et|sur|pour|durant|la|le', notDuration: /(?:apres|toutes les|tous les|dernieres|encore|autres|dans les|avant|bout de|premieres)\s$/,
    stepUp: /(?:progressivement|graduellement|peu a peu|petit a petit|doucement|lentement)[^.]{0,60}?(?:jusqu'a|a|vers)\s(?:la\s)?(?:vitesse\s)?(\d{1,2})\b|(?:augment|mont)[a-z]{0,4}\s[^.]{0,40}?(?:jusqu'a|a)\s(?:la\s)?(?:vitesse\s)?(\d{1,2})\s?,?\s?(?:progressivement|graduellement|peu a peu|petit a petit|doucement)/,
    next: /\bprochaine?|\bsuivante?/,
    verbs: [
      [/^(?:hach|rap|concass|broy|pulveris|emiett|coup|decoup|emin[c]|eminc)(?:er|ez|e|ons)$|^moud(?:re|ez)$/, 'chop'], [/^(?:mix|emulsionn)(?:er|ez|e|ons)$|^puree$/, 'blend'],
      [/^(?:melang|remu|fouett|incorpor|mont)(?:er|ez|e|ons)$|^batt(?:re|ez)$|^bats$/, 'mix'], [/^(?:rissol|dor|saut|torref|caramelis)(?:er|ez|e|ons|ier)$|^reven(?:ir|ez)$|^sais(?:ir|issez)$|^suer$|^fondre$/, 'saute'], [/^(?:petr(?:ir|issez|is)|malax(?:er|ez|e))$/, 'knead'],
    ],
    heat: /\b(?:reduire|reduisez|reduction|epaissir|rissol|revenir|suer|caramelis|saisir|dorer|sauter|fondre|evaporer)/,
    heating: /\b(?:cui(?:re|sez|s)|mijot(?:er|ez)|bouillir|(?:re)?chauff(?:er|ez)|fondre|rissol(?:er|ez)|revenir|dorer|suer)\b/, then: /\b(?:puis|ensuite|apres|pendant ce temps)\b/,
    cupOff: /sans (?:le |mettre le )?(?:gobelet|bouchon)|(?:retir|enlev|ot)(?:er|ez|ant|e) (?:le )?gobelet|(?:a la )?place du gobelet/,
    cupOn: /(?:avec|en laissant|en mettant|mettre|mettez|inser(?:er|ez)) (?:le )?gobelet|gobelet (?:doseur )?(?:en place|insere)/,
    elsewhere: /\b(?:four|enfourn\w*|poele|casserole|faitout|cocotte|marmite|sauteuse|wok|plaque|feu|gril|grill\w*|barbecue|micro-?ondes?|friteuse|airfryer|air fryer|bain-marie|gaufrier|autocuiseur)\b/,
    rest: /\b(?:repos\w*|refrig\w*|frigo|congel\w*|refroidi\w*|au frais|au froid|marin\w*|tremp\w*|lever|pousser?|gonfler|infuser|macerer|tiedir|prendre)\b/,
    cooking: /\b(?:cui(?:re|sez|sson|t)|mijot|mix(?:er|ez)|petri|malax|revenir|rissol|bouilli|hach|melang|saisir|vapeur|remu|fouett|chauff|dorer|suer|fondre|epaissir|reduire|battre)/,
    add: /\b(?:(?:r?ajout|plac|vers|incorpor|depos|dispos|pes|saupoudr|emiett|transfer|install|cass|press|repart|jet|gliss|insere?)(?:er|ez|e|es|ons|s)|met(?:tre|tez|s|tons)|introdui(?:re|sez)|repart(?:ir|issez)|rempl(?:ir|issez)|joi(?:ndre|gnez)|remet(?:tre|tez|s))\b/,
    season: /\b(?:assaisonn(?:er|ez|e|ons)|(?:sal|poivr)(?:er|ez|ons))\b/, serve: /\b(?:serv(?:ir|ez|i|is|ie)|decor(?:er|ez|e)|parsem(?:er|ez|e|es|ee|ees)|garni(?:r|ssez|s|es?)|accompagn(?:er|ez|e|es|ee|ees)|pour servir)\b/,
    move: /\b(?:transvas(?:er|ez|e)|transfer(?:er|ez|e)|vers(?:er|ez|e)|vid(?:er|ez|e)|debarrass(?:er|ez|e)|deverser)\b/, put: /\b(?:repart(?:ir|issez|is)|met(?:tre|tez|s))\b/, clean: /\b(?:vid|rinc|lav|nettoy|essuy)(?:er|ez|e|ier)\b/, outOf: /\b(?:retir|sort|enlev|vid|vers|debarrass|ot)(?:er|ez|e|ir)\b[^.]{0,40}\bdu /, notClean: /\b(?:sans|inutile de|ne pas|pas besoin)\b/,
    partial: /\b(?:moitie|tiers|quart|un peu|une partie|quelques|\d+\s?(?:g|ml|c\.|cuilleres?|louches?))\b/,
    prep: 'dans|sur|au fond d(?:u|e)|en|au|a|remplir|remplissez', article: "le|la|les|l'|votre|chaque", indefinite: 'une?|autre|des|plusieurs',
    steamer: '(?:plateau (?:du )?|panier (?:du )?|recipient (?:du )?|plat (?:du )?)?varoma|cuit[- ]vapeur|(?:accessoire|panier|ensemble|insert|compartiment|bol|plateau)(?: de)?(?: cuisson)?(?: a la)? vapeur', basket: 'panier(?: de)?(?: cuisson)?',
    bowl: "bol(?: mixeur| de mixage| melangeur| du (?:robot|thermomix|mixeur|monsieur cuisine))?|cuve(?: du robot)?|robot|thermomix|mixeur|blender",
    aside: 'bols?|saladiers?|recipients?|jatte|plats?|assiettes?|verres?|verrines?|moules?|poele|casserole|cocotte|plaque|bocal|bocaux|pots?|ramequins?|sauteuse|faitout|planche|plan de travail|coupes?|pichet|cul-de-poule',
    everything: /\btout\b(?! (?:en|de|le|a|juste))/, allIngredients: /\btous (?:les |vos )?(?:autres )?ingredients\b|\b(?:les )?autres ingredients\b|\b(?:le )?reste des ingredients\b|\bingredients restants\b/,
    except: /\b(?:sauf|excepte|a l'exception (?:de|du|des)|hormis|a part)\b/, spices: /\bepices\b/,
    remainingBefore: /\breste (?:de (?:la |l')?|du |des |d')(?:[a-z]+\s)?$/, remainingAfter: /^(?:\s[a-z']+){0,3}\srestante?s?\b/,
    fractions: [[/\bmoitie (?:de (?:la |l')?|du |des |d')(?:[a-z]+\s)?$/, 0.5], [/\b(?:deux|2) tiers (?:de (?:la |l')?|du |des |d')(?:[a-z]+\s)?$/, 2 / 3], [/\bun tiers (?:de (?:la |l')?|du |des |d')(?:[a-z]+\s)?$/, 1 / 3], [/\bun quart (?:de (?:la |l')?|du |des |d')(?:[a-z]+\s)?$/, 0.25]],
    someOf: /\b(?:une partie|un peu) (?:de (?:la |l')|du |des )(?:[a-z]+\s)?$/, destination: /(?:\b(?:a la|au|aux|sur (?:le|la|les)|avec (?:le|la|les))\s|\b(?:a|sur|avec) l')(?:[a-z]+\s)?$/,
    headFirst: true, nameEnd: /\s(?:en|avec|sans|pour|ou|a|au|aux|environ|coupee?s?|hachee?s?|epluchee?s?)\s.*$/,
    breaks: set('et avec dans sur puis en ou pour par au aux a jusqu ainsi que sans pendant'), fillers: set('le la les l de d du des un une votre vos ce cette tout toute toutes'),
    adjectives: set('petit petite petits petites gros grosse grosses grand grande grands grandes beau belle belles bon bonne bonnes frais fraiche fraiches rouge rouges blanc blanche blancs blanches vert verte verts vertes noir noire noirs noires jaune jaunes brun rose doux douce fin fine fines sec seche seches secs moulu moulue rape rapee hache hachee haches hachees coupe coupee coupes coupees froid froide chaud chaude tiede entier entiere entiers liquide epais epaisse mou fondu fondue cuit cuite cuits cuites cru crue crus vierge extra demi sale fume fumee fumes quelques jeune jeunes mur murs mure mures epluche epluchee epluches epluchees neutre complet complete'),
    parts: set('blanc blancs filet filets cuisse cuisses escalope escalopes graine graines chair pave paves'),
    vague: set('legume legumes viande fruit fruits melange poudre sauce concentre bouillon jus graine graines filet filets puree terre pate'),
    liquid: /\b(?:eau|bouillon|lait|vin)\b/, greased: /\b(?:graiss\w*|badigeonn\w*)\b[^.,]{0,40}$/,
    notFood: /^(?:melange|pate|preparation|sauce|soupe|appareil|liquide|cuisson|portion|morceau|temps|minute|seconde|masse|puree|farce)/,
    verbNouns: { saler: ['sel'], salez: ['sel'], poivrer: ['poivre'], poivrez: ['poivre'] },
    stem: (w) => stemOr(w, w.replace(/(?:s|x)$/, '').replace(/e$/, '')),
    abbreviation: /(?:^|[\s/'’])(?:env|ca|min|mn|sec|vit|c|s|cuil|ex|pers|temp|max|gr|g|ml|soupe|cafe)\.$/i, listPrefix: /^(?:[ée]tape\s?\d{1,2}\s?[:.)-]?|\d{1,2}\s?[.):]|[-•*·▢☐□–])\s*/i,
    tip: /^(?:l')?(?:astuces?|conseils?|notes?|remarques?|variantes?|suggestions?)(?: du chef)?(?: \d)?\s?(?::|$)/, tipInline: /\s(?:ASTUCES?|CONSEILS?)\b\s?:?\s/,
    programs: [[/^(?:petrir|petrissage|malaxer|malaxage)$/, 'knet'], [/^(?:cuisson (?:a la )?vapeur|cuire a la vapeur|vapeur)$/, 'dampfgar'], [/^(?:saisir|rissoler)$/, 'anbrat'], [/^turbo$/, 'turbo']],
    scale: /^(?:balance|peser|pesee)$/, manual: /^cuisson manuelle$/, left: /^(?:gauche|(?:rotation|marche) a gauche|sens inverse)$/, right: /^(?:droite|(?:rotation|marche) a droite)$/,
  },
  it: {
    sec: 'second[oi]|sec|s', min: 'minut[oi]|mins?', hour: 'or[ae]|h', halfHour: "mezz'?ora", one: "un[oa']?", primes: true,
    speed: 'velocita|vel\\.?', to: 'a|fino a', from: 'da', degrees: 'gradi(?: c(?:entigradi)?)?',
    reverse: '(?:in )?(?:senso |rotazione |funzione |modalita )?antiorari[oa]|rotazione (?:a sinistra|verso sinistra|sinistrorsa|inversa)|senso inverso', forward: '(?:senso |rotazione )?orari[oa]|rotazione (?:a destra|destrorsa)',
    dough: '(?:velocita |vel\\.? |funzione |modalita )?spiga|(?:funzione|modalita|programma) (?:impasto|impastare)', gentle: '(?:velocita|vel\\.?) (?:soft|cucchiaio|mescolamento)|(?:funzione|modalita) mescolamento', gentleShort: 'soft|cucchiaio|mescolamento',
    button: '(?:tasto|pulsante|funzione|modalita|programma) (?:di |per )?[«"]?(?:cottura a )?(?:vapore|rosolare|rosolatura|soffriggere|impastare|impasto|spiga|turbo)[»"]?',
    join: "a|ad|alla|per|con|e|in|su|la|temperatura|temp\\.?|di", notDuration: /(?:dopo|ogni|ultim[ie]|altr[ie]|entro|prima di|prim[ie]|ancora)\s$/,
    stepUp: /(?:gradualmente|progressivamente|lentamente|poco a poco|poco alla volta|man mano)[^.]{0,60}?(?:fino a(?:lla)?|alla|a)\s(?:velocita\s|vel\.?\s)?(\d{1,2})\b|(?:aument|port|alz)[a-z]{0,5}\s[^.]{0,40}?(?:fino a(?:lla)?|alla|a)\s(?:velocita\s|vel\.?\s)?(\d{1,2})\s?,?\s?(?:gradualmente|progressivamente|lentamente|poco a poco|poco alla volta)/,
    next: /\bprossim|\bsuccessiv/,
    verbs: [
      [/^(?:trit|grattugi|sminuzz|macin|polverizz|sbriciol)(?:are|ate|a|atel[aeio])$/, 'chop'], [/^(?:frull|omogeneizz|emulsion)(?:are|ate|a|atel[aeio])$/, 'blend'],
      [/^(?:mescol|amalgam|mont|incorpor|lavor)(?:are|ate|a)$|^sbatt(?:ere|ete|i)$/, 'mix'], [/^(?:rosol|insapor|salt|tost|dor|stuf)(?:are|ate|ire|ite|a)$|^soffrigg(?:ere|ete|i)$|^appassire$/, 'saute'], [/^impast(?:are|ate|a)$/, 'knead'],
    ],
    heat: /\b(?:ridurre|riducete|riduci|restringere|addensare|soffrigg|rosol|insapor|caramell|appassire|evaporare|sfumare|tostare)/,
    heating: /\b(?:cuoc(?:ere|ete|i)|bollire|(?:ri)?scald(?:are|ate)|soffrigg(?:ere|ete)|rosol(?:are|ate)|sciogliere|stufare|insaporire)\b/, then: /\b(?:poi|quindi|dopo|nel frattempo|infine)\b/,
    cupOff: /senza (?:il )?misurino|(?:togli(?:ere|ete|endo)?|rimuov(?:ere|ete)|tolto) (?:il )?misurino|al posto del misurino/,
    cupOn: /(?:con|inseri(?:re|te)|mettere|posizionare) (?:il )?misurino/,
    elsewhere: /\b(?:forno|infornar?\w*|padella|pentol\w*|casseruola|tegame|fornello|fuoco|griglia|grigliare|microonde|friggitrice|barbecue|piastra|bagnomaria|wok)\b/,
    rest: /\b(?:ripos\w*|frigo\w*|raffredd\w*|congel\w*|freezer|marin\w*|lievit\w*|ammollo|infusione|intiepidi\w*|rassodare)\b/,
    cooking: /\b(?:cuoc|cott|bolli|frull|impast|soffrigg|rosol|mescol|amalgam|trit|sobboll|stuf|vapore|scald|insapor|tost|addens|ridu|sbatt|mont(?:are|ate))/,
    add: /\b(?:(?:aggiung|mett|rimett|romp|cosparg|introduc)(?:ere|er|ete|i|iamo|endo)|(?:vers|incorpor|adagi|sistem|pes|introdur|trasfer|spolver|sbriciol|colloc|posizion)(?:are|ar|ate|a|re|ire|ite)|un(?:ire|ir|ite|isci|endo)|inseri(?:re|r|te|sci)|dispo(?:rre|r|nete|ni)|pon(?:ete|i)|porre|distribui(?:re|r|te|sci)|riemp(?:ire|ite))(?:l[aeio]|n[ei]|ci|vi|si)?\b/,
    season: /\b(?:aggiust|sal|pep|insapor|condi)(?:are|ate|a|ire|ite|re|te)\b|\bregolare di\b/, serve: /\b(?:servi(?:re|te|to|ta|ti|te)?|decor(?:are|ate|a)|guarni(?:re|te|ti)|completare|completate|accompagn(?:are|ate|ati?))\b/,
    move: /\b(?:trasferi(?:re|te|sci)|vers(?:are|ate|a)|travas(?:are|ate)|svuot(?:are|ate|a))(?:l[aeio])?\b/, put: /\b(?:mett(?:ere|er|ete|i)|divid(?:ere|ete)|distribui(?:re|te|sci))(?:l[aeio])?\b/, clean: /\b(?:svuot|sciacqu|lav|puli|asciug)(?:are|ate|a|re|te)\b/, outOf: /\b(?:togli(?:ere|ete)?|rimuov(?:ere|ete|i)|tirar?e?|estra(?:rre|ete)|vers(?:are|ate))\b[^.]{0,40}\bdal /, notClean: /\b(?:senza|non)\b/,
    partial: /\b(?:meta|terzo|quarto|un po'?|una parte|alcun[ie]|\d+\s?(?:g|ml|cucchiai\w*|mestol\w*))\b/,
    prep: "in|nel(?:l[oae]|l'|)|nei|negli|su|sul(?:l[oae]|l'|)|sui|dentro(?: al)?|al|a|riempire|riempite", article: "il|lo|la|i|gli|le|l'|ogni", indefinite: "un[oa']?|altr[oa]",
    steamer: '(?:vassoio (?:del )?|recipiente (?:del )?|campana (?:del )?)?varoma|vaporiera|(?:cestello|accessorio|vassoio)(?: per)?(?: la)?(?: cottura)?(?: a| il)? vapore', basket: 'cestello(?: di cottura)?|cestino',
    bowl: 'boccale(?: del (?:bimby|robot))?|recipiente (?:di miscelazione|del robot)|robot|bimby|frullatore|mixer',
    aside: 'ciotol[ae]|ciotolin[ae]|terrina|pirofila|teglia|piatt[oi]|bicchier[ei]|bicchierini|stamp[oi]|padella|pentola|casseruola|insalatiera|vasett[oi]|coppett[ae]|spianatoia|piano di lavoro|recipiente|contenitore|tegame|barattol[oi]|tagliere|caraffa',
    everything: /\b(?:tutto|il tutto)\b/, allIngredients: /\btutti (?:gli |i vostri )?(?:altri )?ingredienti\b|\b(?:gli )?altri ingredienti\b|\b(?:il )?resto degli ingredienti\b|\bingredienti (?:restanti|rimanenti|rimasti)\b|\b(?:restanti|rimanenti) ingredienti\b/,
    except: /\b(?:tranne|eccetto|ad eccezione d(?:i|el|ella|ell'|ei|egli|elle)|escluso|esclusa|meno)\b/, spices: /\bspezie\b/,
    remainingBefore: /\b(?:resto d(?:el |ella |ell'|ei |egli |elle )|(?:restant|rimanent)[ei]\s)(?:[a-z]+\s)?$/, remainingAfter: /^(?:\s[a-z']+){0,3}\s(?:restant[ei]|rimanent[ei]|rimast[oaie]|avanzat[oaie])\b/,
    fractions: [[/\bmeta (?:d(?:el |ella |ell'|ei |egli |elle )|dell[oa] )?(?:[a-z]+\s)?$/, 0.5], [/\b(?:due|2) terzi (?:d(?:el |ella |ell'|ei |egli |elle ))(?:[a-z]+\s)?$/, 2 / 3], [/\bun terzo (?:d(?:el |ella |ell'|ei |egli |elle ))(?:[a-z]+\s)?$/, 1 / 3], [/\bun quarto (?:d(?:el |ella |ell'|ei |egli |elle ))(?:[a-z]+\s)?$/, 0.25]],
    someOf: /\b(?:una parte|parte|un po'?) (?:d(?:el |ella |ell'|ei |egli |elle ))(?:[a-z]+\s)?$/, destination: /(?:\b(?:al|allo|alla|ai|agli|alle|sul|sulla|sui|sulle|con (?:il|lo|la|i|gli|le))\s|\b(?:all|sull|con l)')(?:[a-z]+\s)?$/,
    headFirst: true, nameEnd: /\s(?:in|con|senza|per|o|oppure|a|al|alla|allo|circa|tagliat[oaie]|tritat[oaie]|sbucciat[oaie])\s.*$/,
    breaks: set('e ed con in nel nella nello nei negli nelle sul sulla poi per o oppure a al alla allo ai agli alle fino senza su'), fillers: set("il lo la i gli le l di d del dello della dell dei degli delle un uno una tutto tutta tutte tutti"),
    adjectives: set("piccolo piccola piccoli piccole grande grandi grosso grossa grossi grosse bello bella fresco fresca freschi fresche rosso rossa rossi rosse bianco bianca bianchi bianche verde verdi nero nera neri nere giallo gialla gialli gialle dolce dolci fine fini secco secca secchi secche macinato macinata grattugiato grattugiata tritato tritata tritati tagliato tagliata tagliati tagliate freddo fredda caldo calda tiepido tiepida intero intera interi intere liquida morbido fuso cotto cotta cotti cotte crudo cruda vergine extravergine fino salato affumicato affumicata maturo maturi mature sbucciato sbucciata sbucciate sbucciati semi integrale"),
    parts: set('petto petti filetto filetti coscia cosce semi polpa fesa cime'),
    vague: set('verdura verdure ortaggi carne frutta composto polvere salsa concentrato brodo succo semi filetto filetti'),
    liquid: /\b(?:acqua|brodo|latte|vino)\b/, greased: /\b(?:unt[oaie]|ung\w*|spennell\w*)\b[^.,]{0,40}$/,
    notFood: /^(?:composto|impasto|pastella|salsa|sugo|zuppa|liquido|cottura|porzion|pezz|tempo|minut|second|crema|purea|preparazione)/,
    verbNouns: { salare: ['sale'], salate: ['sale'], pepare: ['pepe'], pepate: ['pepe'] },
    stem: (w) => stemOr(w, w.replace(/([cg])h(?=[ei]$)/, '$1').replace(/[aeio]{1,2}$/, '')),
    abbreviation: /(?:^|[\s/])(?:ca|min|sec|vel|temp|cucch|gr|g|ml|es|max|q\.b|q\. b)\.$/i, listPrefix: /^(?:(?:passaggio|passo|fase)\s?\d{1,2}\s?[:.)-]?|\d{1,2}\s?[.):]|[-•*·▢☐□–])\s*/i,
    tip: /^(?:il )?(?:consigli(?:o)?|suggeriment[oi]|not[ae]|variant[ei]|trucch?[oi])(?: dello chef)?(?: \d)?\s?(?::|$)/, tipInline: /\s(?:CONSIGLI(?:O)?|SUGGERIMENT[OI])\b\s?:?\s/,
    programs: [[/^(?:impastare|impasto)$/, 'knet'], [/^(?:cottura a vapore|cuocere a vapore)$/, 'dampfgar'], [/^rosolare$/, 'anbrat'], [/^turbo$/, 'turbo']],
    scale: /^(?:bilancia|pesare)$/, manual: /^cottura manuale$/, left: /^(?:sinistra|(?:rotazione )?antiorari[oa]|rotazione a sinistra)$/, right: /^(?:destra|(?:rotazione )?orari[oa]|rotazione a destra)$/,
  },
  es: {
    sec: 'segundos?|segs?|s', min: 'minutos?|mins?', hour: 'horas?|h', halfHour: 'media hora', one: 'un[ao]?', primes: true,
    speed: '(?:velocidad|vel\\.?)(?: progresiva)?', to: 'a|hasta', from: 'de|desde', degrees: 'grados(?: c(?:entigrados|elsius)?)?',
    reverse: '(?:con |en )?(?:giro|rotacion|marcha) (?:a la izquierda|inversa|inverso|izquierda|atras)|(?:en )?sentido (?:inverso|antihorario|contrario)|giro izquierda', forward: '(?:giro|rotacion) (?:a la derecha|derecha)|sentido horario',
    dough: '(?:velocidad |vel\\.? |funcion |modo |programa )?espiga|(?:funcion|modo|programa) (?:de )?(?:amasar|amasado|masa)', gentle: '(?:velocidad|vel\\.?) (?:cuchara|mariposa cuchara|soft)|(?:funcion|modo) cuchara', gentleShort: 'cuchara|soft',
    button: '(?:boton|tecla|funcion|modo|programa) (?:de |del |para )?[«"]?(?:(?:coccion|cocer|cocinar) (?:al )?)?(?:vapor|vaporera|rehogar|sofreir|saltear|dorar|amasar|amasado|espiga|turbo)[»"]?',
    join: "a|en|durante|con|y|por|la|el|temperatura|temp\\.?|de|unos", notDuration: /(?:despues de|tras|cada|ultimos|otros|antes de|primeros|dentro de|pasados)\s$/,
    stepUp: /(?:progresivamente|gradualmente|poco a poco|lentamente|paulatinamente)[^.]{0,60}?(?:hasta|a)\s(?:la\s|llegar a\s)?(?:la\s)?(?:velocidad\s|vel\.?\s)?(\d{1,2})\b|(?:aument|sub)[a-z]{0,5}\s[^.]{0,40}?(?:hasta|a)\s(?:la\s)?(?:velocidad\s|vel\.?\s)?(\d{1,2})\s?,?\s?(?:progresivamente|gradualmente|poco a poco|lentamente|paulatinamente)/,
    next: /\bsiguiente|\bproxim/,
    verbs: [
      [/^(?:pic|troce|rall|desmenuz|mol|muel|pulveri[cz]|pulveriz|desmig)(?:ar|e|a|er|ue|que|en|amos)$|^pique$|^pulverice$|^desmenuce$/, 'chop'], [/^(?:tritur|bat|emulsion|licu)(?:ar|e|a|en|ir|amos)$/, 'blend'],
      [/^(?:mezcl|mont|integr|incorpor)(?:ar|e|a|en|amos)$|^remov(?:er|emos)$|^remuev[ae]$/, 'mix'], [/^(?:sofr\w{1,5}|rehog\w{1,3}|dor(?:ar|e|a)|salte(?:ar|e|a)|poch(?:ar|e|a)|tost(?:ar|e|a)|tueste|sellar)$/, 'saute'], [/^amas(?:ar|e|a|en|amos)$/, 'knead'],
    ],
    heat: /\b(?:reduc|reduz|espes|sofr|rehog|carameli|dorar|dore\b|evapor|poch|salte|tostar)/,
    heating: /\b(?:coc(?:er|inar|ine)|cueza|cuece|hervir|hierva|calentar|derretir|derrita|fundir|sofreir|sofria|rehog(?:ar|ue)|poch(?:ar|e))\b/, then: /\b(?:luego|despues|a continuacion|mientras tanto|entonces)\b/,
    cupOff: /sin (?:el |poner el )?(?:cubilete|vaso medidor|vasito|tapon)|(?:retir|quit)(?:ar|e|a|ando) (?:el )?(?:cubilete|vaso medidor|vasito)|en lugar del (?:cubilete|vaso medidor|vasito)/,
    cupOn: /con (?:el )?(?:cubilete|vaso medidor)|(?:poner|ponga|pon|coloque|coloca) (?:el )?(?:cubilete|vaso medidor)|cubilete puesto/,
    elsewhere: /\b(?:horno|hornear|hornee|sarten|cazo|cazuela|olla|cacerola|fuego|parrilla|plancha|grill|microondas|freidora|airfryer|barbacoa|vitroceramica|bano maria|gratinar|gratine)\b/,
    rest: /\b(?:repos\w*|frigo\w*|nevera|refriger\w*|enfri\w*|congel\w*|marin\w*|macer\w*|remojo|levar|leudar|ferment\w*|infusion\w*|atemperar|templar|cuajar)\b/,
    cooking: /\b(?:coc(?:er|cion|in)|cuec|cueza|herv|hierv|sofr|rehog|tritur|amas|mezcl|bat[ae]?r?\b|remov|remuev|calent|caliente \d|poch|dorar|trocee|picar|pique|vapor|espes|reduc|program)/,
    add: /\b(?:anad(?:ir|a|e|imos|an|iendo)|(?:re)?pon(?:er|ga|gan|emos|ed|e)?|(?:ech|agreg|agregu|incorpor|pes|sum|espolvore|casc|coloc|coloqu|traspas|llen|viert|integr|vuelc|volc|deposit|exprim|met)(?:ar|e|a|en|an|amos|er)|vert(?:er|emos)|introdu(?:cir|zca|ce|zcan)|distribu(?:ir|ya|ye)|dispon(?:er|ga)|desmenu(?:zar|ce|za))(?:l[aeo]s?|se)?\b/,
    season: /\b(?:sal(?:ar|e)|salpimentar|salpimiente|salpimienta|sazon(?:ar|e|a)|condimentar|condimente|rectifi\w*|ajust(?:ar|e) de sal)\b/, serve: /\b(?:serv(?:ir|imos|ido|ida)|sirv(?:a|e|an|iendo)|decor(?:ar|e|a|ado)|adorn(?:ar|e|a)|acompan(?:ar|e|a|ado|ada)|espolvore(?:ar|e|a|ado) con|para servir)\b/,
    move: /\b(?:viert(?:a|e|an)|verter|pas(?:ar|e|a)|traspas(?:ar|e|a)|vaci(?:ar|e|a)|vuelqu?e|volcar|trasvas(?:ar|e|a)|transferir|transfiera)(?:l[aeo]s?)?\b/, put: /\b(?:pon(?:er|ga|gan)?|repart(?:ir|a|e)|ech(?:ar|e|a)|distribu(?:ir|ya|ye))(?:l[aeo]s?)?\b/, clean: /\b(?:vaci|aclar|lav|limpi|enjuag|enjuagu|sec)(?:ar|e|a)\b/, outOf: /\b(?:retir|sac|saqu|quit|viert|vaci|extrai?g?)(?:ar|e|a)(?:l[aeo]s?)?\b[^.]{0,40}\bdel /, notClean: /\b(?:sin|no|hace falta)\b/,
    partial: /\b(?:mitad|tercio|cuarto|un poco|una parte|parte de|algun[oa]s|\d+\s?(?:g|ml|cucharad\w*|cazos?))\b/,
    prep: 'en|al|a|dentro del?|sobre|hasta|llenar|llene', article: 'el|la|los|las|cada|su', indefinite: 'una?|otr[oa]s?|unos|unas|varios',
    steamer: '(?:recipiente (?:del? )?|bandeja (?:del? )?)?varoma|vaporera|(?:accesorio|bandeja|recipiente|cesta) (?:de |para (?:cocer )?)?(?:al )?vapor', basket: 'cestillo(?: de coccion)?|cestito|cest[oa](?: de coccion)?|accesorio de coccion',
    bowl: 'vaso(?! medidor)(?: mezclador)?(?: del? (?:la )?(?:thermomix|robot|maquina|batidora))?|jarra(?: mezcladora)?|recipiente mezclador|robot|thermomix|batidora',
    aside: 'bols?|boles|cuencos?|fuentes?|bandejas?|platos?|moldes?|sarten|cazo|cazuela|olla|cacerola|copas?|vasos|vasitos|recipientes?|ensaladera|encimera|superficie(?: de trabajo| enharinada)?|tabla|tazas?|tarros?|jarrita',
    everything: /\btodo\b(?! (?:el|lo))/, allIngredients: /\btodos (?:los |sus )?(?:demas |otros )?ingredientes\b|\b(?:los )?(?:demas|otros) ingredientes\b|\b(?:el )?resto de (?:los )?ingredientes\b|\bingredientes restantes\b/,
    except: /\b(?:excepto|salvo|menos|a excepcion del?|sin contar)\b/, spices: /\bespecias\b/,
    remainingBefore: /\bresto (?:de (?:la |las |los |l[ao] )?|del )(?:[a-z]+\s)?$|\brestantes?\s$/, remainingAfter: /^(?:\s[a-z]+){0,3}\s(?:restantes?|que qued[ae]n?|sobrantes?|reservad[oa]s? restantes?)\b/,
    fractions: [[/\bmitad (?:de (?:la |las |los )?|del )(?:[a-z]+\s)?$/, 0.5], [/\b(?:dos|2) tercios (?:de (?:la |las |los )?|del )(?:[a-z]+\s)?$/, 2 / 3], [/\bun tercio (?:de (?:la |las |los )?|del )(?:[a-z]+\s)?$/, 1 / 3], [/\bun cuarto (?:de (?:la |las |los )?|del )(?:[a-z]+\s)?$/, 0.25]],
    someOf: /\b(?:una parte|parte|un poco) (?:de (?:la |las |los )|del )(?:[a-z]+\s)?$/, destination: /\b(?:a (?:la|las|los)|al|sobre (?:el|la|las|los)|con (?:el|la|las|los)) (?:[a-z]+\s)?$/,
    headFirst: true, nameEnd: /\s(?:en|con|sin|para|o|a|al|aprox|cortad[oa]s?|picad[oa]s?|pelad[oa]s?)\s.*$/,
    breaks: set('y e con en luego o para al a hasta por sobre sin despues mientras'), fillers: set('el la los las de del un una unos unas todo toda todos todas su sus'),
    adjectives: set('pequeno pequena pequenos pequenas grande grandes gran buen buena buenas fresco fresca frescos frescas rojo roja rojos rojas blanco blanca blancos blancas verde verdes negro negra negros negras amarillo amarilla dulce dulces fino fina seco seca secos secas molido molida rallado rallada picado picada picados picadas cortado cortada cortados cortadas frio fria caliente tibio templada entero entera enteros enteras liquida espeso blando derretida cocido cocida cocidos cocidas crudo cruda virgen extra salado ahumado ahumada maduro maduros madura maduras pelado pelada pelados peladas mediano mediana medianos medianas suave integral'),
    parts: set('pechuga pechugas filete filetes muslo muslos lomo lomos semillas solomillo ramilletes'),
    vague: set('verdura verduras carne fruta mezcla polvo salsa concentrado caldo zumo semillas filete filetes'),
    liquid: /\b(?:agua|caldo|leche|vino)\b/, greased: /\b(?:engras\w*|untad[oa]s?|pincel\w*)\b[^.,]{0,40}$/,
    notFood: /^(?:mezcla|masa|salsa|sopa|liquido|coccion|porcion|trozo|tiempo|minuto|segundo|crema|pure|preparacion|relleno)/,
    verbNouns: { salar: ['sal'], salpimentar: ['sal', 'pimienta'], salpimiente: ['sal', 'pimienta'], salpimienta: ['sal', 'pimienta'] },
    stem: (w) => stemOr(w, w.replace(/s$/, '').replace(/z$/, 'c').replace(/[aeo]$/, '')),
    abbreviation: /(?:^|[\s/])(?:aprox|ca|min|seg|vel|temp|cda|cdas|cdta|cdtas|cdita|gr|g|ml|p\. ?ej|max|c\.s)\.$/i, listPrefix: /^(?:paso\s?\d{1,2}\s?[:.)-]?|\d{1,2}\s?[.):]|[-•*·▢☐□–])\s*/i,
    tip: /^(?:el )?(?:consejos?|trucos?|sugerencias?|notas?|variantes?)(?: del chef)?(?: \d)?\s?(?::|$)/, tipInline: /\s(?:CONSEJOS?|TRUCOS?|SUGERENCIAS?)\b\s?:?\s/,
    programs: [[/^(?:amasar|amasado)$/, 'knet'], [/^(?:vaporera|cocer al vapor|coccion al vapor)$/, 'dampfgar'], [/^(?:rehogar|sofreir)$/, 'anbrat'], [/^turbo$/, 'turbo']],
    scale: /^(?:balanza|bascula|pesar)$/, manual: /^coccion manual$/, left: /^(?:izquierda|(?:giro|marcha) (?:a la izquierda|inverso|atras))$/, right: /^(?:derecha|giro a la derecha)$/,
  },
};

// ---------- Sprache erkennen ----------

/**
 * Häufige Wörter, gefaltet. „la“, „de“ und „in“ stehen in mehreren Sprachen und helfen nicht.
 * Portugiesisch und Niederländisch liest die App nicht. Sie stehen hier, damit sie nicht als Spanisch
 * oder Englisch durchgehen und falsch verstanden werden.
 */
const COMMON: Record<ImportLang | 'pt' | 'nl', Set<string>> = {
  de: set('und der die das den dem mit bei auf zum zur nach fur oder eine einen einem ist geben zugeben dazugeben stufe minuten sekunden wasser mehl salz pfeffer zucker zwiebel zwiebeln kartoffeln knoblauch eier milch sahne zutaten zubereitung anweisung linkslauf prise portionen personen mixbehalter mixtopf schneiden garen kochen ruhren zerkleinern schritte waage nahrwerte kochzeit topf teig'),
  en: set('the and of with into to add for until or then seconds minutes speed chopped fresh onion onions garlic water salt pepper flour sugar oil cream cup cups tbsp tsp bowl cook mix heat place chop blend stir serve serves servings method instructions make medium large'),
  fr: set("et les des du une au aux dans avec pendant ajouter ajoutez mettre mettez verser versez vitesse puis pour le sur jusqu sel poivre oignon oignons ail huile farine beurre sucre eau lait cuire hacher mixer melanger melangez bol gousse gousses cuillere cuilleres soupe personnes minutes secondes est sont"),
  it: set("il gli di nel nella nello del della dell dei delle degli con per e ed un una aggiungere aggiungete unire unite mettere mettete tritare cuocere frullare mescolare olio sale pepe cipolla aglio farina burro zucchero acqua latte minuti secondi velocita vel antiorario boccale le ingredienti preparazione porzioni persone cucchiaio cucchiai cucchiaino fino poi"),
  es: set('el los las y en con una un del por para anadir anada ponga poner pon echar agregar mezclar cocer programar programe aceite sal pimienta cebolla ajo harina mantequilla azucar agua leche minutos segundos seg velocidad vel vaso ingredientes preparacion raciones personas cucharada cucharadas cucharadita hasta izquierda luego'),
  pt: set('os as um uma com em do da dos das nao ate no na e adicione junte coloque deite azeite farinha acucar agua cebola alho manteiga leite velocidade minutos segundos tigela copo colher ingredientes preparo modo ou por sal para'),
  nl: set('het een van met voeg toe snelheid minuten seconden ui uien knoflook boter suiker zout water bloem eetlepel theelepel bereiding voor doe meng kook tot snijd peper olie personen ingredienten niet zijn'),
};
/** So viel Text reicht zum Erkennen, auch bei riesigen Seiten. */
const LOOK_AT = 20_000;

/** Sprache des Rezepttexts. Deutsch gilt, solange nichts anderes deutlich vorne liegt. */
export function detectLang(text: string): ImportLang {
  const counts = new Map<string, number>();
  for (const w of fold(text.slice(0, LOOK_AT)).match(/[a-z]+/g) ?? []) counts.set(w, Math.min(5, (counts.get(w) ?? 0) + 1));
  const score = (words: Set<string>) => [...counts].reduce((sum, [w, n]) => sum + (words.has(w) ? n : 0), 0);
  const de = score(COMMON.de);
  let best: ImportLang | 'pt' | 'nl' = 'de';
  let top = Math.max(2, de * 1.3);
  for (const l of ['en', 'fr', 'it', 'es', 'pt', 'nl'] as const) {
    const s = score(COMMON[l]);
    if (s > top) { best = l; top = s; }
  }
  return best === 'pt' || best === 'nl' ? 'de' : best;
}
