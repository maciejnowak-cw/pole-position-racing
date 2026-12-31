// Countries with a flag in assets/flags: every one there is.
export const FLAGS = new Set(`
  ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc
  cd cf cg ch ci ck cl cm cn co cp cr cu cv cw cx cy cz de dg dj dk dm do dz ec ee eg eh er es et eu fi fj fk fm fo fr
  ga gb gb-eng gb-nir gb-sct gb-wls gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu ic id ie il
  im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg
  mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn
  pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tf tg th tj tk
  tl tm tn to tr tt tv tw tz ua ug um un us uy uz va vc ve vg vi vn vu wf ws xk ye yt za zm zw
`.trim().split(/\s+/));

// Other ways of writing a country in the sheet. The usual Polish and English names of every country are known already
// (from the browser's own list, see countryCode), so a new country needs nothing here.
const NAMES = {
  'poland': 'pl', 'polska': 'pl',
  'belgium': 'be', 'belgia': 'be',
  'united kingdom': 'gb', 'uk': 'gb', 'great britain': 'gb', 'wielka brytania': 'gb',
  'england': 'gb-eng', 'anglia': 'gb-eng',
  'scotland': 'gb-sct', 'szkocja': 'gb-sct',
  'wales': 'gb-wls', 'walia': 'gb-wls',
  'northern ireland': 'gb-nir',
  'germany': 'de', 'niemcy': 'de',
  'spain': 'es', 'hiszpania': 'es',
  'portugal': 'pt', 'portugalia': 'pt',
  'hungary': 'hu', 'węgry': 'hu', 'wegry': 'hu',
  'greece': 'gr', 'grecja': 'gr',
  'denmark': 'dk', 'dania': 'dk',
  'netherlands': 'nl', 'holland': 'nl', 'holandia': 'nl', 'niderlandy': 'nl',
  'finland': 'fi', 'finlandia': 'fi',
  'romania': 'ro', 'rumunia': 'ro',
  'india': 'in', 'indie': 'in',
  'croatia': 'hr', 'chorwacja': 'hr',
  'usa': 'us', 'united states': 'us', 'united states of america': 'us', 'stany zjednoczone': 'us',
  'slovenia': 'si', 'słowenia': 'si',
  'cyprus': 'cy', 'cypr': 'cy',
  'sweden': 'se', 'szwecja': 'se',
  'brazil': 'br', 'brazylia': 'br',
  'lebanon': 'lb', 'liban': 'lb',
  'hong kong': 'hk', 'hongkong': 'hk',
  'lithuania': 'lt', 'litwa': 'lt',
  'ukraine': 'ua', 'ukraina': 'ua',
  'france': 'fr', 'francja': 'fr',
  'italy': 'it', 'włochy': 'it', 'wlochy': 'it',
  'austria': 'at',
  'switzerland': 'ch', 'szwajcaria': 'ch',
  'czech republic': 'cz', 'czechia': 'cz', 'czechy': 'cz',
  'slovakia': 'sk', 'słowacja': 'sk',
  'norway': 'no', 'norwegia': 'no',
  'ireland': 'ie', 'irlandia': 'ie',
  'latvia': 'lv', 'łotwa': 'lv',
  'estonia': 'ee',
  'belarus': 'by', 'białoruś': 'by',
  'russia': 'ru', 'rosja': 'ru',
  'serbia': 'rs',
  'bosnia and herzegovina': 'ba', 'bośnia i hercegowina': 'ba',
  'montenegro': 'me', 'czarnogóra': 'me',
  'bulgaria': 'bg', 'bułgaria': 'bg',
  'albania': 'al', 'andorra': 'ad',
  'turkey': 'tr', 'türkiye': 'tr', 'turcja': 'tr',
  'canada': 'ca', 'kanada': 'ca',
  'mexico': 'mx', 'meksyk': 'mx',
  'argentina': 'ar', 'argentyna': 'ar',
  'australia': 'au', 'new zealand': 'nz', 'nowa zelandia': 'nz',
  'japan': 'jp', 'japonia': 'jp', 'china': 'cn', 'chiny': 'cn',
  'south africa': 'za', 'rpa': 'za',
  'luxembourg': 'lu', 'luksemburg': 'lu', 'monaco': 'mc',
  'uae': 'ae', 'zea': 'ae', 'emiraty arabskie': 'ae', 'korea': 'kr', 'macedonia': 'mk', 'bosnia': 'ba', 'bośnia': 'ba',
  'republic of ireland': 'ie', 'vatican': 'va', 'watykan': 'va',
  'ivory coast': 'ci', 'wybrzeże kości słoniowej': 'ci',
  'iceland': 'is', 'islandia': 'is', 'malta': 'mt',
};

// Capitals, accents, dots, "the" and extra spaces make no difference.
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.]/g, '').replace(/ł/g, 'l').replace(/&/g, 'and')
  .replace(/[’'`]/g, '').replace(/^the /, '').replace(/\s+/g, ' ').trim();
let codes = null; // name -> code, made on first use

export function countryCode(name) {
  const key = plain(name || '');
  if (!key) return '';
  if (!codes) {
    codes = new Map();
    for (const lang of ['en', 'pl']) {
      const names = new Intl.DisplayNames([lang], { type: 'region' });
      for (const iso of FLAGS) if (iso.length === 2) codes.set(plain(names.of(iso.toUpperCase())), iso);
    }
    for (const [n, iso] of Object.entries(NAMES)) codes.set(plain(n), iso);
  }
  return codes.get(key) || (FLAGS.has(key) ? key : ''); // the two-letter code itself works too
}

// Track code from the sheet -> flag-icons code.
export const TRACK_COUNTRY = {
  ABU: 'ae', AUS: 'au', AUT: 'at', AZE: 'az', BAH: 'bh', BEL: 'be', BRA: 'br', CAN: 'ca',
  CHI: 'cn', FRA: 'fr', GBR: 'gb', HUN: 'hu', ITA: 'it', IMO: 'it', JAP: 'jp', MEX: 'mx',
  MON: 'mc', NET: 'nl', POR: 'pt', RUS: 'ru', SAU: 'sa', SIN: 'sg', SPA: 'es', USA: 'us',
  MIA: 'us', LAS: 'us', QAT: 'qa', MAD: 'es', TUR: 'tr', CHN: 'cn', JPN: 'jp', NED: 'nl',
};

// Fallback full names for track codes (the sheet's TRACK DATA list wins when present).
export const TRACK_NAMES = {
  ABU: 'Yas Marina Circuit', AUS: 'Albert Park Circuit', AUT: 'Red Bull Ring', AZE: 'Baku City Circuit',
  BAH: 'Bahrain International Circuit', BEL: 'Circuit de Spa-Francorchamps', BRA: 'Autódromo José Carlos Pace',
  CAN: 'Circuit Gilles-Villeneuve', CHI: 'Shanghai International Circuit', FRA: 'Circuit Paul Ricard',
  GBR: 'Silverstone Circuit', HUN: 'Hungaroring', ITA: 'Autodromo Nazionale Monza', IMO: 'Autodromo Enzo e Dino Ferrari',
  JAP: 'Suzuka International Racing Course', MEX: 'Autódromo Hermanos Rodríguez', MON: 'Circuit de Monaco',
  NET: 'Circuit Zandvoort', POR: 'Autódromo Internacional do Algarve', RUS: 'Sochi Autodrom',
  SAU: 'Jeddah Corniche Circuit', SIN: 'Marina Bay Street Circuit', SPA: 'Circuit de Barcelona-Catalunya',
  USA: 'Circuit of The Americas', MIA: 'Miami International Autodrome', LAS: 'Las Vegas Strip Circuit',
  QAT: 'Losail International Circuit', MAD: 'Madring',
};

// Short, well-known track names shown everywhere on the site; also search words, so "Spa" or "COTA" finds the track.
export const SHORT_TRACK_NAME = {
  ABU: 'Yas Marina', AUS: 'Albert Park', AUT: 'Red Bull Ring', AZE: 'Baku', BAH: 'Bahrain', BEL: 'Spa', BRA: 'Interlagos',
  CAN: 'Montreal', CHI: 'Shanghai', FRA: 'Paul Ricard', GBR: 'Silverstone', HUN: 'Hungaroring', ITA: 'Monza', IMO: 'Imola',
  JAP: 'Suzuka', MEX: 'Mexico City', MON: 'Monaco', NET: 'Zandvoort', POR: 'Portimão', RUS: 'Sochi', SAU: 'Jeddah',
  SIN: 'Marina Bay', SPA: 'Barcelona', USA: 'COTA', MIA: 'Miami', LAS: 'Las Vegas', QAT: 'Lusail', MAD: 'Madring',
};
