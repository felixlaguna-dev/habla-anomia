/**
 * Static geography data for the map-naming exercises (world-map, spain-map).
 *
 * This file is pure data — no IndexedDB, no seeding, never touches
 * `db.words`. Geo sessions are generated straight from these banks so they
 * work on a fresh DB with zero seeded words.
 *
 * Difficulty IS the tier (1–5), which the per-exercise-type adaptive EMA
 * (adaptive-difficulty.ts) ramps automatically:
 *
 * The ladder is deliberately stretched so the adaptive EMA drills the
 * simple concepts hard before the harder ones surface (a difficulty value
 * more than ~2 tiers from the current level is near-zero-weight):
 *
 *   World  1 = continents · 4 = memorable countries · 5 = other countries
 *          6 = capitals of memorable countries · 7 = capitals of the rest
 *   Spain  1 = autonomous communities · 4 = memorable provinces · 5 = other
 *          provinces · 6/7 = provincial capitals (only where the capital's
 *          name differs from the province)
 *
 * The empty 2–3 band is the point: levels 1.0–2.5 serve continents/
 * communities almost exclusively, and countries only enter around level 3.
 *
 * Region ids link each entity to the generated path data
 * (geo-paths-world.ts / geo-paths-spain.ts — see scripts/generate-geo-maps.mjs):
 *   - world countries → ISO3 code, except Russia which highlights the
 *     `groups.rus` pair (Urals-clipped east/west pieces)
 *   - world continents → group key over member countries (+ split Russia)
 *   - Spanish provinces → the ISO 3166-2 suffix (ES-VI → 'vi'); Ceuta/Melilla
 *     are single regions of their own
 *   - Spanish communities → resolved at runtime from their provinces
 *     (see highlightRegionIds in geo-session.ts); mapRegionId equals the
 *     community id itself as a marker
 *
 * Capital questions highlight the parent shape (country / province), so a
 * capital entity reuses its parent's mapRegionId.
 */
import type { GeoEntity, Language, LocaleNames } from '$lib/types/geo-types';

const n = (defaultEs: string, o: Partial<LocaleNames> = {}): LocaleNames => {
  // o.es overrides the positional name (Intl-baked forms that aren't the
  // wanted Spanish name, e.g. "Côte d'Ivoire" → "Costa de Marfil") and becomes
  // the fallback for the other locales.
  const es = o.es ?? defaultEs;
  return { es, ca: o.ca ?? es, eu: o.eu ?? es, en: o.en ?? es };
};

/** All geo entities (world + Spain) — the banks below are views of this. */
export const GEO_ENTITIES: GeoEntity[] = [
  // ── World · Tier 1: the seven continents ──
  continent('continent-europe', 'europe', n('Europa')),
  continent('continent-asia', 'asia', n('Asia')),
  continent('continent-africa', 'africa', n('África', { ca: 'Àfrica', eu: 'Afrika', en: 'Africa' })),
  continent('continent-oceania', 'oceania', n('Oceanía', { ca: 'Oceania', eu: 'Ozeania', en: 'Oceania' })),
  continent('continent-antarctica', 'antarctica', n('Antártida', { ca: 'Antàrtida', eu: 'Antartika', en: 'Antarctica' })),
  continent('continent-south-america', 'south-america', n('Sudamérica', { ca: 'Amèrica del Sud', eu: 'Hego Amerika', en: 'South America' })),
  continent('continent-north-america', 'north-america', n('Norteamérica', { ca: 'Amèrica del Nord', eu: 'Ipar Amerika', en: 'North America' })),

  // ── Spain · Tier 1: the 17 autonomous communities ──
  // mapRegionId = own id; resolved via member provinces at runtime.
  community('community-andalucia', n('Andalucía', { ca: 'Andalusia', eu: 'Andaluzia', en: 'Andalusia' })),
  community('community-aragon', n('Aragón', { ca: 'Aragó', eu: 'Aragoi' })),
  community('community-asturias', n('Asturias', { ca: 'Astúries' })),
  community('community-baleares', n('Baleares', { ca: 'Illes Balears', en: 'Balearic Islands' })),
  community('community-canarias', n('Canarias', { ca: 'Canàries', eu: 'Kanariak', en: 'Canary Islands' })),
  community('community-cantabria', n('Cantabria', { ca: 'Cantàbria' })),
  community('community-clm', n('Castilla-La Mancha', { ca: 'Castella-La Manxa', eu: 'Gaztela-Mantxa' })),
  community('community-cyl', n('Castilla y León', { ca: 'Castella i Lleó', eu: 'Gaztela eta Leon', en: 'Castile and León' })),
  community('community-cataluna', n('Cataluña', { ca: 'Catalunya', eu: 'Katalunia', en: 'Catalonia' })),
  community('community-valencia', n('Comunidad Valenciana', { ca: 'Comunitat Valenciana', eu: 'Valentziako Erkidegoa', en: 'Valencian Community' })),
  community('community-extremadura', n('Extremadura', { ca: 'Extremadura', eu: 'Extremadura', en: 'Extremadura' })),
  community('community-galicia', n('Galicia', { ca: 'Galícia', eu: 'Galizia' })),
  community('community-madrid', n('Madrid', { ca: 'Madrid', eu: 'Madril' })),
  community('community-murcia', n('Murcia', { ca: 'Múrcia', eu: 'Murtzia' })),
  community('community-navarra', n('Navarra', { ca: 'Navarra', eu: 'Nafarroa', en: 'Navarre' })),
  community('community-pais-vasco', n('País Vasco', { ca: 'País Basc', eu: 'Euskadi', en: 'Basque Country' })),
  community('community-rioja', n('La Rioja', { ca: 'la Rioja', eu: 'Errioxa' })),

  // ── Spain · Tiers 4/5: provinces (50 + Ceuta + Melilla = 52) ──
  // Ceuta/Melilla have no parent community (autonomous cities).
  province('ce', 4, undefined, n('Ceuta')),
  province('ml', 4, undefined, n('Melilla')),
  province('vi', 4, 'community-pais-vasco', n('Álava', { eu: 'Araba' })),
  province('bi', 4, 'community-pais-vasco', n('Bizkaia', { ca: 'Biscaia' })),
  province('ss', 4, 'community-pais-vasco', n('Gipuzkoa')),
  province('m', 4, 'community-madrid', n('Madrid', { eu: 'Madril' })),
  province('b', 4, 'community-cataluna', n('Barcelona')),
  province('v', 4, 'community-valencia', n('Valencia', { ca: 'València' })),
  province('a', 4, 'community-valencia', n('Alicante', { ca: 'Alacant' })),
  province('mu', 4, 'community-murcia', n('Murcia', { ca: 'Múrcia', eu: 'Murtzia' })),
  province('se', 4, 'community-andalucia', n('Sevilla')),
  province('ma', 4, 'community-andalucia', n('Málaga')),
  province('gr', 4, 'community-andalucia', n('Granada')),
  province('co', 4, 'community-andalucia', n('Córdoba')),
  province('ca', 4, 'community-andalucia', n('Cádiz')),
  province('z', 4, 'community-aragon', n('Zaragoza')),
  province('c', 4, 'community-galicia', n('A Coruña')),
  province('po', 4, 'community-galicia', n('Pontevedra')),
  province('o', 4, 'community-asturias', n('Asturias', { ca: 'Astúries' })),
  province('s', 4, 'community-cantabria', n('Cantabria', { ca: 'Cantàbria' })),
  province('na', 4, 'community-navarra', n('Navarra', { ca: 'Navarra', eu: 'Nafarroa', en: 'Navarre' })),
  province('gi', 4, 'community-cataluna', n('Girona')),
  province('l', 4, 'community-cataluna', n('Lleida', { en: 'Lleida' })),
  province('pm', 4, 'community-baleares', n('Baleares', { ca: 'Illes Balears' })),
  province('gc', 4, 'community-canarias', n('Las Palmas')),
  province('tf', 4, 'community-canarias', n('Santa Cruz de Tenerife')),
  province('va', 4, 'community-cyl', n('Valladolid')),
  province('sa', 4, 'community-cyl', n('Salamanca')),
  province('al', 5, 'community-andalucia', n('Almería')),
  province('h', 5, 'community-andalucia', n('Huelva')),
  province('j', 5, 'community-andalucia', n('Jaén')),
  province('hu', 5, 'community-aragon', n('Huesca')),
  province('te', 5, 'community-aragon', n('Teruel')),
  province('ab', 5, 'community-clm', n('Albacete')),
  province('cr', 5, 'community-clm', n('Ciudad Real')),
  province('cu', 5, 'community-clm', n('Cuenca')),
  province('gu', 5, 'community-clm', n('Guadalajara')),
  province('to', 5, 'community-clm', n('Toledo')),
  province('av', 5, 'community-cyl', n('Ávila', { ca: 'Àvila' })),
  province('bu', 5, 'community-cyl', n('Burgos')),
  province('le', 5, 'community-cyl', n('León')),
  province('p', 5, 'community-cyl', n('Palencia')),
  province('sg', 5, 'community-cyl', n('Segovia')),
  province('so', 5, 'community-cyl', n('Soria')),
  province('za', 5, 'community-cyl', n('Zamora')),
  province('t', 5, 'community-cataluna', n('Tarragona')),
  province('cs', 5, 'community-valencia', n('Castellón', { ca: 'Castelló' })),
  province('ba', 5, 'community-extremadura', n('Badajoz')),
  province('cc', 5, 'community-extremadura', n('Cáceres')),
  province('lu', 5, 'community-galicia', n('Lugo')),
  province('or', 5, 'community-galicia', n('Ourense')),
  province('lo', 5, 'community-rioja', n('La Rioja', { ca: 'la Rioja', eu: 'Errioxa' })),

  // ── Spain · Tiers 6/7: provincial capitals whose name differs from the
  //    province (trivial same-name capitals ask nothing). Ceuta/Melilla never
  //    appear here by design. ──
  provinceCapital('vi', 6, n('Vitoria-Gasteiz', { eu: 'Gasteiz' })),
  provinceCapital('bi', 6, n('Bilbao', { eu: 'Bilbo' })),
  provinceCapital('ss', 6, n('Donostia-San Sebastián', { ca: 'Sant Sebastià', eu: 'Donostia', en: 'San Sebastián' })),
  provinceCapital('c', 6, n('Santiago de Compostela')),
  provinceCapital('o', 6, n('Oviedo')),
  provinceCapital('s', 6, n('Santander')),
  provinceCapital('na', 6, n('Pamplona', { eu: 'Iruña' })),
  provinceCapital('pm', 6, n('Palma')),
  provinceCapital('ba', 7, n('Mérida')),
  provinceCapital('lo', 7, n('Logroño')),

  // ── World · Tiers 4/5: countries (sovereign states in the 110m basemap) ──

  country('afg', 5, 'continent-asia', n("Afganistán", { ca: "Afganistan", eu: "Afganistan", en: "Afghanistan" })),
  country('ago', 5, 'continent-africa', n("Angola")),
  country('alb', 5, 'continent-europe', n("Albania", { ca: "Albània" })),
  country('are', 5, 'continent-asia', n("Emiratos Árabes Unidos", { ca: "Emirats Àrabs Units", eu: "Arabiar Emirerri Batuak", en: "United Arab Emirates" })),
  country('arg', 4, 'continent-south-america', n("Argentina")),
  country('arm', 5, 'continent-asia', n("Armenia", { ca: "Armènia" })),
  country('aus', 4, 'continent-oceania', n("Australia", { ca: "Austràlia" })),
  country('aut', 4, 'continent-europe', n("Austria", { ca: "Àustria" })),
  country('aze', 5, 'continent-asia', n("Azerbaiyán", { ca: "Azerbaidjan", eu: "Azerbaijan", en: "Azerbaijan" })),
  country('bdi', 5, 'continent-africa', n("Burundi")),
  country('bel', 4, 'continent-europe', n("Bélgica", { ca: "Bèlgica", eu: "Belgika", en: "Belgium" })),
  country('ben', 5, 'continent-africa', n("Benín", { eu: "Benin", en: "Benin" })),
  country('bfa', 5, 'continent-africa', n("Burkina Faso")),
  country('bgd', 5, 'continent-asia', n("Bangladés", { ca: "Bangladesh", eu: "Bangladesh", en: "Bangladesh" })),
  country('bgr', 5, 'continent-europe', n("Bulgaria", { ca: "Bulgària" })),
  country('bhs', 5, 'continent-north-america', n("Bahamas", { ca: "Bahames", eu: "Bahamak" })),
  country('bih', 5, 'continent-europe', n("Bosnia y Herzegovina", { ca: "Bòsnia i Hercegovina", eu: "Bosnia-Herzegovina", en: "Bosnia & Herzegovina" })),
  country('blr', 5, 'continent-europe', n("Bielorrusia", { ca: "Belarús", en: "Belarus" })),
  country('blz', 5, 'continent-north-america', n("Belice", { ca: "Belize", eu: "Belize", en: "Belize" })),
  country('bol', 4, 'continent-south-america', n("Bolivia", { ca: "Bolívia" })),
  country('bra', 4, 'continent-south-america', n("Brasil", { en: "Brazil" })),
  country('brn', 5, 'continent-asia', n("Brunéi", { ca: "Brunei", eu: "Brunei", en: "Brunei" })),
  country('btn', 5, 'continent-asia', n("Bután", { ca: "Bhutan", eu: "Bhutan", en: "Bhutan" })),
  country('bwa', 5, 'continent-africa', n("Botsuana", { ca: "Botswana", eu: "Botswana", en: "Botswana" })),
  country('caf', 5, 'continent-africa', n("República Centroafricana", { ca: "República Centreafricana", eu: "Afrika Erdiko Errepublika", en: "Central African Republic" })),
  country('can', 4, 'continent-north-america', n("Canadá", { ca: "Canadà", eu: "Kanada", en: "Canada" })),
  country('che', 4, 'continent-europe', n("Suiza", { ca: "Suïssa", eu: "Suitza", en: "Switzerland" })),
  country('chl', 4, 'continent-south-america', n("Chile", { ca: "Xile", eu: "Txile" })),
  country('chn', 4, 'continent-asia', n("China", { ca: "Xina", eu: "Txina" })),
  country('civ', 5, 'continent-africa', n("Côte d’Ivoire", { ca: "Costa d'Ivori", eu: "Boli Kosta", en: "Ivory Coast", es: "Costa de Marfil" })),
  country('cmr', 5, 'continent-africa', n("Camerún", { ca: "Camerun", eu: "Kamerun", en: "Cameroon" })),
  country('cod', 5, 'continent-africa', n("República Democrática del Congo", { ca: "República Democràtica del Congo", eu: "Kongoko Errepublika Demokratikoa", en: "Democratic Republic of the Congo" })),
  country('cog', 5, 'continent-africa', n("Congo", { ca: "Congo - Brazzaville", eu: "Kongo", en: "Congo - Brazzaville" })),
  country('col', 4, 'continent-south-america', n("Colombia", { ca: "Colòmbia", eu: "Kolonbia" })),
  country('cri', 5, 'continent-north-america', n("Costa Rica")),
  country('cub', 4, 'continent-north-america', n("Cuba", { eu: "Kuba" })),
  country('cyp', 5, 'continent-asia', n("Chipre", { ca: "Xipre", eu: "Zipre", en: "Cyprus" })),
  country('cze', 5, 'continent-europe', n("Chequia", { ca: "Txèquia", eu: "Txekia", en: "Czechia" })),
  country('deu', 4, 'continent-europe', n("Alemania", { ca: "Alemanya", en: "Germany" })),
  country('dji', 5, 'continent-africa', n("Yibuti", { ca: "Djibouti", eu: "Djibuti", en: "Djibouti" })),
  country('dnk', 4, 'continent-europe', n("Dinamarca", { eu: "Danimarka", en: "Denmark" })),
  country('dom', 5, 'continent-north-america', n("República Dominicana", { eu: "Dominikar Errepublika", en: "Dominican Republic" })),
  country('dza', 4, 'continent-africa', n("Argelia", { ca: "Algèria", eu: "Aljeria", en: "Algeria" })),
  country('ecu', 4, 'continent-south-america', n("Ecuador", { ca: "Equador", eu: "Ekuador" })),
  country('egy', 4, 'continent-africa', n("Egipto", { ca: "Egipte", en: "Egypt" })),
  country('eri', 5, 'continent-africa', n("Eritrea")),
  country('esp', 4, 'continent-europe', n("España", { ca: "Espanya", eu: "Espainia", en: "Spain" })),
  country('est', 5, 'continent-europe', n("Estonia", { ca: "Estònia" })),
  country('eth', 5, 'continent-africa', n("Etiopía", { ca: "Etiòpia", eu: "Etiopia", en: "Ethiopia" })),
  country('fin', 4, 'continent-europe', n("Finlandia", { ca: "Finlàndia", en: "Finland" })),
  country('fji', 5, 'continent-oceania', n("Fiyi", { ca: "Fiji", eu: "Fiji", en: "Fiji" })),
  country('fra', 4, 'continent-europe', n("Francia", { ca: "França", eu: "Frantzia", en: "France" })),
  country('gab', 5, 'continent-africa', n("Gabón", { ca: "Gabon", eu: "Gabon", en: "Gabon" })),
  country('gbr', 4, 'continent-europe', n("Reino Unido", { ca: "Regne Unit", eu: "Erresuma Batua", en: "United Kingdom" })),
  country('geo', 5, 'continent-asia', n("Georgia", { ca: "Geòrgia" })),
  country('gha', 5, 'continent-africa', n("Ghana")),
  country('gin', 5, 'continent-africa', n("Guinea", { eu: "Ginea" })),
  country('gmb', 5, 'continent-africa', n("Gambia", { ca: "Gàmbia" })),
  country('gnb', 5, 'continent-africa', n("Guinea-Bisáu", { ca: "Guinea Bissau", eu: "Ginea Bissau", en: "Guinea-Bissau" })),
  country('gnq', 5, 'continent-africa', n("Guinea Ecuatorial", { ca: "Guinea Equatorial", eu: "Ekuatore Ginea", en: "Equatorial Guinea" })),
  country('grc', 4, 'continent-europe', n("Grecia", { ca: "Grècia", eu: "Grezia", en: "Greece" })),
  country('gtm', 5, 'continent-north-america', n("Guatemala")),
  country('guy', 5, 'continent-south-america', n("Guyana")),
  country('hnd', 5, 'continent-north-america', n("Honduras", { ca: "Hondures" })),
  country('hrv', 5, 'continent-europe', n("Croacia", { ca: "Croàcia", eu: "Kroazia", en: "Croatia" })),
  country('hti', 5, 'continent-north-america', n("Haití", { eu: "Haiti", en: "Haiti" })),
  country('hun', 5, 'continent-europe', n("Hungría", { ca: "Hongria", eu: "Hungaria", en: "Hungary" })),
  country('idn', 5, 'continent-asia', n("Indonesia", { ca: "Indonèsia" })),
  country('ind', 4, 'continent-asia', n("India", { ca: "Índia" })),
  country('irl', 4, 'continent-europe', n("Irlanda", { en: "Ireland" })),
  country('irn', 5, 'continent-asia', n("Irán", { ca: "Iran", eu: "Iran", en: "Iran" })),
  country('irq', 5, 'continent-asia', n("Irak", { ca: "Iraq", en: "Iraq" })),
  country('isl', 5, 'continent-europe', n("Islandia", { ca: "Islàndia", en: "Iceland" })),
  country('isr', 5, 'continent-asia', n("Israel")),
  country('ita', 4, 'continent-europe', n("Italia", { ca: "Itàlia", en: "Italy" })),
  country('jam', 5, 'continent-north-america', n("Jamaica", { eu: "Jamaika" })),
  country('jor', 5, 'continent-asia', n("Jordania", { ca: "Jordània", en: "Jordan" })),
  country('jpn', 4, 'continent-asia', n("Japón", { ca: "Japó", eu: "Japonia", en: "Japan" })),
  country('kaz', 5, 'continent-asia', n("Kazajistán", { ca: "Kazakhstan", eu: "Kazakhstan", en: "Kazakhstan" })),
  country('ken', 5, 'continent-africa', n("Kenia", { ca: "Kenya", eu: "Kenya", en: "Kenya" })),
  country('kgz', 5, 'continent-asia', n("Kirguistán", { ca: "Kirguizstan", eu: "Kirgizistan", en: "Kyrgyzstan" })),
  country('khm', 5, 'continent-asia', n("Camboya", { ca: "Cambodja", eu: "Kanbodia", en: "Cambodia" })),
  country('kor', 5, 'continent-asia', n("Corea del Sur", { ca: "Corea del Sud", eu: "Hego Korea", en: "South Korea" })),
  country('kos', 5, 'continent-europe', n("Kosovo")),
  country('kwt', 5, 'continent-asia', n("Kuwait")),
  country('lao', 5, 'continent-asia', n("Laos", { ca: "Lao" })),
  country('lbn', 5, 'continent-asia', n("Líbano", { ca: "Líban", eu: "Libano", en: "Lebanon" })),
  country('lbr', 5, 'continent-africa', n("Liberia", { ca: "Libèria" })),
  country('lby', 5, 'continent-africa', n("Libia", { ca: "Líbia", en: "Libya" })),
  country('lka', 5, 'continent-asia', n("Sri Lanka")),
  country('lso', 5, 'continent-africa', n("Lesoto", { ca: "Lesotho", eu: "Lesotho", en: "Lesotho" })),
  country('ltu', 5, 'continent-europe', n("Lituania", { ca: "Lituània", en: "Lithuania" })),
  country('lux', 5, 'continent-europe', n("Luxemburgo", { ca: "Luxemburg", eu: "Luxenburgo", en: "Luxembourg" })),
  country('lva', 5, 'continent-europe', n("Letonia", { ca: "Letònia", en: "Latvia" })),
  country('mar', 4, 'continent-africa', n("Marruecos", { ca: "Marroc", eu: "Maroko", en: "Morocco" })),
  country('mda', 5, 'continent-europe', n("Moldavia", { ca: "Moldàvia", en: "Moldova" })),
  country('mdg', 5, 'continent-africa', n("Madagascar", { eu: "Madagaskar" })),
  country('mex', 4, 'continent-north-america', n("México", { ca: "Mèxic", eu: "Mexiko", en: "Mexico" })),
  country('mkd', 5, 'continent-europe', n("Macedonia del Norte", { ca: "Macedònia del Nord", eu: "Ipar Mazedonia", en: "North Macedonia" })),
  country('mli', 5, 'continent-africa', n("Mali")),
  country('mmr', 5, 'continent-asia', n("Myanmar (Birmania)", { ca: "Myanmar (Birmània)", en: "Myanmar (Burma)" })),
  country('mne', 5, 'continent-europe', n("Montenegro")),
  country('mng', 5, 'continent-asia', n("Mongolia", { ca: "Mongòlia" })),
  country('moz', 5, 'continent-africa', n("Mozambique", { ca: "Moçambic", eu: "Mozambike" })),
  country('mrt', 5, 'continent-africa', n("Mauritania", { ca: "Mauritània" })),
  country('mwi', 5, 'continent-africa', n("Malaui", { ca: "Malawi", eu: "Malawi", en: "Malawi" })),
  country('mys', 5, 'continent-asia', n("Malasia", { ca: "Malàisia", eu: "Malaysia", en: "Malaysia" })),
  country('nam', 5, 'continent-africa', n("Namibia", { ca: "Namíbia" })),
  country('ner', 5, 'continent-africa', n("Níger", { eu: "Niger", en: "Niger" })),
  country('nga', 4, 'continent-africa', n("Nigeria", { ca: "Nigèria" })),
  country('nic', 5, 'continent-north-america', n("Nicaragua", { eu: "Nikaragua" })),
  country('nld', 4, 'continent-europe', n("Países Bajos", { ca: "Països Baixos", eu: "Herbehereak", en: "Netherlands" })),
  country('nor', 4, 'continent-europe', n("Noruega", { eu: "Norvegia", en: "Norway" })),
  country('npl', 5, 'continent-asia', n("Nepal")),
  country('nzl', 4, 'continent-oceania', n("Nueva Zelanda", { ca: "Nova Zelanda", eu: "Zeelanda Berria", en: "New Zealand" })),
  country('omn', 5, 'continent-asia', n("Omán", { ca: "Oman", eu: "Oman", en: "Oman" })),
  country('pak', 5, 'continent-asia', n("Pakistán", { ca: "Pakistan", eu: "Pakistan", en: "Pakistan" })),
  country('pan', 5, 'continent-north-america', n("Panamá", { ca: "Panamà", eu: "Panama", en: "Panama" })),
  country('per', 4, 'continent-south-america', n("Perú", { eu: "Peru", en: "Peru" })),
  country('phl', 5, 'continent-asia', n("Filipinas", { ca: "Filipines", eu: "Filipinak", en: "Philippines" })),
  country('png', 5, 'continent-oceania', n("Papúa Nueva Guinea", { ca: "Papua Nova Guinea", eu: "Papua Ginea Berria", en: "Papua New Guinea" })),
  country('pol', 4, 'continent-europe', n("Polonia", { ca: "Polònia", en: "Poland" })),
  country('prk', 5, 'continent-asia', n("Corea del Norte", { ca: "Corea del Nord", eu: "Ipar Korea", en: "North Korea" })),
  country('prt', 4, 'continent-europe', n("Portugal")),
  country('pry', 4, 'continent-south-america', n("Paraguay", { ca: "Paraguai", eu: "Paraguai" })),
  country('pse', 5, 'continent-asia', n("Territorios Palestinos", { ca: "Palestina", eu: "Palestinar Lurralde Okupatuak", en: "Palestine", es: "Palestina" })),
  country('qat', 5, 'continent-asia', n("Catar", { ca: "Qatar", eu: "Qatar", en: "Qatar" })),
  country('rou', 5, 'continent-europe', n("Rumanía", { ca: "Romania", eu: "Errumania", en: "Romania" })),
  country('rus', 4, 'continent-europe', n("Rusia", { ca: "Rússia", eu: "Errusia", en: "Russia" })),
  country('rwa', 5, 'continent-africa', n("Ruanda", { en: "Rwanda" })),
  country('sau', 5, 'continent-asia', n("Arabia Saudí", { ca: "Aràbia Saudí", eu: "Saudi Arabia", en: "Saudi Arabia" })),
  country('sdn', 5, 'continent-africa', n("Sudán", { ca: "Sudan", eu: "Sudan", en: "Sudan" })),
  country('sen', 5, 'continent-africa', n("Senegal")),
  country('slb', 5, 'continent-oceania', n("Islas Salomón", { ca: "Illes Salomó", eu: "Salomon Uharteak", en: "Solomon Islands" })),
  country('sle', 5, 'continent-africa', n("Sierra Leona", { ca: "Sierra Leone", en: "Sierra Leone" })),
  country('slv', 5, 'continent-north-america', n("El Salvador")),
  country('som', 5, 'continent-africa', n("Somalia", { ca: "Somàlia" })),
  country('srb', 5, 'continent-europe', n("Serbia", { ca: "Sèrbia" })),
  country('ssd', 5, 'continent-africa', n("Sudán del Sur", { ca: "Sudan del Sud", eu: "Hego Sudan", en: "South Sudan" })),
  country('sur', 5, 'continent-south-america', n("Surinam", { en: "Suriname" })),
  country('svk', 5, 'continent-europe', n("Eslovaquia", { ca: "Eslovàquia", eu: "Eslovakia", en: "Slovakia" })),
  country('svn', 5, 'continent-europe', n("Eslovenia", { ca: "Eslovènia", en: "Slovenia" })),
  country('swe', 4, 'continent-europe', n("Suecia", { ca: "Suècia", eu: "Suedia", en: "Sweden" })),
  country('swz', 5, 'continent-africa', n("Esuatini", { ca: "Eswatini", eu: "Swazilandia", en: "Eswatini" })),
  country('syr', 5, 'continent-asia', n("Siria", { ca: "Síria", en: "Syria" })),
  country('tcd', 5, 'continent-africa', n("Chad", { ca: "Txad", eu: "Txad" })),
  country('tgo', 5, 'continent-africa', n("Togo")),
  country('tha', 5, 'continent-asia', n("Tailandia", { ca: "Tailàndia", eu: "Thailandia", en: "Thailand" })),
  country('tjk', 5, 'continent-asia', n("Tayikistán", { ca: "Tadjikistan", eu: "Tajikistan", en: "Tajikistan" })),
  country('tkm', 5, 'continent-asia', n("Turkmenistán", { ca: "Turkmenistan", eu: "Turkmenistan", en: "Turkmenistan" })),
  country('tls', 5, 'continent-asia', n("Timor-Leste", { eu: "Ekialdeko Timor" })),
  country('tto', 5, 'continent-north-america', n("Trinidad y Tobago", { ca: "Trinidad i Tobago", eu: "Trinidad eta Tobago", en: "Trinidad & Tobago" })),
  country('tun', 5, 'continent-africa', n("Túnez", { ca: "Tunísia", eu: "Tunisia", en: "Tunisia" })),
  country('tur', 4, 'continent-asia', n("Turquía", { ca: "Turquia", eu: "Turkia", en: "Türkiye" })),
  country('twn', 5, 'continent-asia', n("Taiwán", { ca: "Taiwan", eu: "Taiwan", en: "Taiwan" })),
  country('tza', 5, 'continent-africa', n("Tanzania", { ca: "Tanzània" })),
  country('uga', 5, 'continent-africa', n("Uganda")),
  country('ukr', 4, 'continent-europe', n("Ucrania", { ca: "Ucraïna", eu: "Ukraina", en: "Ukraine" })),
  country('ury', 4, 'continent-south-america', n("Uruguay", { ca: "Uruguai", eu: "Uruguai" })),
  country('usa', 4, 'continent-north-america', n("Estados Unidos", { ca: "Estats Units", eu: "Ameriketako Estatu Batuak", en: "United States" })),
  country('uzb', 5, 'continent-asia', n("Uzbekistán", { ca: "Uzbekistan", eu: "Uzbekistan", en: "Uzbekistan" })),
  country('ven', 4, 'continent-south-america', n("Venezuela", { ca: "Veneçuela" })),
  country('vnm', 5, 'continent-asia', n("Vietnam")),
  country('vut', 5, 'continent-oceania', n("Vanuatu")),
  country('yem', 5, 'continent-asia', n("Yemen", { ca: "Iemen" })),
  country('zaf', 4, 'continent-africa', n("Sudáfrica", { ca: "Sud-àfrica", eu: "Hegoafrika", en: "South Africa" })),
  country('zmb', 5, 'continent-africa', n("Zambia", { ca: "Zàmbia" })),
  country('zwe', 5, 'continent-africa', n("Zimbabue", { ca: "Zimbàbue", eu: "Zimbabwe", en: "Zimbabwe" })),

  // ── World · Tiers 6/7: capitals (one entity per country; countries whose
  //    capital shares the Spanish country name — Kuwait, Luxemburgo, Túnez,
  //    Yibuti — are omitted as trivial) ──
  capital('afg', 7, n("Kabul")),
  capital('ago', 7, n("Luanda")),
  capital('alb', 7, n("Tirana")),
  capital('are', 7, n("Abu Dabi", { en: "Abu Dhabi" })),
  capital('arg', 6, n("Buenos Aires")),
  capital('arm', 7, n("Ereván", { en: "Yerevan", ca: "Erevan" })),
  capital('aus', 6, n("Canberra")),
  capital('aut', 6, n("Viena", { en: "Vienna" })),
  capital('aze', 7, n("Bakú", { en: "Baku" })),
  capital('bdi', 7, n("Guitega", { ca: "Gitega", en: "Gitega" }), { capitals: ["Guitega", "Bujumbura"] }),
  capital('bel', 6, n("Bruselas", { ca: "Brussel·les", en: "Brussels", eu: "Brusela" })),
  capital('ben', 7, n("Porto-Novo")),
  capital('bfa', 7, n("Uagadugú", { en: "Ouagadougou" })),
  capital('bgd', 7, n("Daca", { en: "Dhaka" })),
  capital('bgr', 7, n("Sofía", { en: "Sofia" })),
  capital('bhs', 7, n("Nasáu")),
  capital('bih', 7, n("Sarajevo")),
  capital('blr', 7, n("Minsk")),
  capital('blz', 7, n("Belmopán")),
  capital('bol', 6, n("Sucre"), { capitals: ["Sucre", "La Paz"] }),
  capital('bra', 6, n("Brasilia", { ca: "Brasília", eu: "Brasília", en: "Brasília" })),
  capital('brn', 7, n("Bandar Seri Begawan")),
  capital('btn', 7, n("Timbu", { en: "Thimphu" })),
  capital('bwa', 7, n("Gaborone")),
  capital('caf', 7, n("Bangui")),
  capital('can', 6, n("Ottawa")),
  capital('che', 6, n("Berna", { en: "Bern" })),
  capital('chl', 6, n("Santiago")),
  capital('chn', 6, n("Pekín", { en: "Beijing", ca: "Pequín", eu: "Pekin" })),
  capital('civ', 7, n("Yamusukro", { en: "Yamoussoukro" })),
  capital('cmr', 7, n("Yaundé", { en: "Yaoundé" })),
  capital('cod', 7, n("Kinsasa", { en: "Kinshasa" })),
  capital('cog', 7, n("Brazzaville")),
  capital('col', 6, n("Bogotá")),
  capital('cri', 7, n("San José")),
  capital('cub', 6, n("La Habana", { en: "Havana" })),
  capital('cyp', 7, n("Nicosia")),
  capital('cze', 7, n("Praga", { en: "Prague" })),
  capital('deu', 6, n("Berlín", { en: "Berlin" })),
  capital('dnk', 6, n("Copenhague", { ca: "Copenhaguen", en: "Copenhagen", eu: "Kopenhage" })),
  capital('dom', 7, n("Santo Domingo")),
  capital('dza', 6, n("Argel", { ca: "Alger", en: "Algiers", eu: "Aljer" })),
  capital('ecu', 6, n("Quito")),
  capital('egy', 6, n("El Cairo", { ca: "el Caire", en: "Cairo", eu: "Kairo" })),
  capital('eri', 7, n("Asmara")),
  capital('esp', 6, n("Madrid")),
  capital('est', 7, n("Tallin", { en: "Tallinn" })),
  capital('eth', 7, n("Adís Abeba", { en: "Addis Ababa", ca: "Addis Abeba" })),
  capital('fin', 6, n("Helsinki")),
  capital('fji', 7, n("Suva")),
  capital('fra', 6, n("París", { en: "Paris", eu: "Paris" })),
  capital('gab', 7, n("Libreville")),
  capital('gbr', 6, n("Londres", { en: "London" })),
  capital('geo', 7, n("Tiflis", { en: "Tbilisi" })),
  capital('gha', 7, n("Acra", { en: "Accra" })),
  capital('gin', 7, n("Conakri")),
  capital('gmb', 7, n("Banjul")),
  capital('gnb', 7, n("Bisáu", { en: "Bissau" })),
  capital('gnq', 7, n("Malabo")),
  capital('grc', 6, n("Atenas", { ca: "Atenes", en: "Athens" })),
  capital('gtm', 7, n("Ciudad de Guatemala", { en: "Guatemala City" })),
  capital('guy', 7, n("Georgetown")),
  capital('hnd', 7, n("Tegucigalpa")),
  capital('hrv', 7, n("Zagreb")),
  capital('hti', 7, n("Puerto Príncipe", { en: "Port-au-Prince" })),
  capital('hun', 7, n("Budapest")),
  capital('idn', 7, n("Yakarta", { en: "Jakarta" })),
  capital('ind', 6, n("Nueva Delhi", { en: "New Delhi" })),
  capital('irl', 6, n("Dublín", { en: "Dublin" })),
  capital('irn', 7, n("Teherán", { en: "Tehran" })),
  capital('irq', 7, n("Bagdad", { en: "Baghdad" })),
  capital('isl', 7, n("Reikiavik", { en: "Reykjavík", ca: "Reykjavík" })),
  capital('isr', 7, n("Jerusalén", { en: "Jerusalem", ca: "Jerusalem", eu: "Jerusalem" })),
  capital('ita', 6, n("Roma", { en: "Rome" })),
  capital('jam', 7, n("Kingston")),
  capital('jor', 7, n("Amán")),
  capital('jpn', 6, n("Tokio", { en: "Tokyo", ca: "Tòquio" })),
  capital('kaz', 7, n("Astaná", { en: "Astana" })),
  capital('ken', 7, n("Nairobi")),
  capital('kgz', 7, n("Biskek", { en: "Bishkek" })),
  capital('khm', 7, n("Nom Pen", { en: "Phnom Penh" })),
  capital('kor', 7, n("Seúl", { en: "Seoul", ca: "Seül", eu: "Seul" })),
  capital('kos', 7, n("Pristina")),
  capital('lao', 7, n("Vientián", { en: "Vientiane" })),
  capital('lbn', 7, n("Beirut")),
  capital('lbr', 7, n("Monrovia")),
  capital('lby', 7, n("Trípoli", { en: "Tripoli" })),
  capital('lka', 7, n("Colombo"), { capitals: ["Colombo", "Sri Jayawardenapura Kotte"] }),
  capital('lso', 7, n("Maseru")),
  capital('ltu', 7, n("Vilna", { en: "Vilnius" })),
  capital('lva', 7, n("Riga")),
  capital('mar', 6, n("Rabat")),
  capital('mda', 7, n("Chisináu", { en: "Chișinău" })),
  capital('mdg', 7, n("Antananarivo")),
  capital('mex', 6, n("Ciudad de México", { en: "Mexico City", ca: "Ciutat de Mèxic" })),
  capital('mkd', 7, n("Skopie", { en: "Skopje" })),
  capital('mli', 7, n("Bamako")),
  capital('mmr', 7, n("Naipyidó", { en: "Naypyidaw" })),
  capital('mne', 7, n("Podgorica")),
  capital('mng', 7, n("Ulán Bator", { en: "Ulaanbaatar" })),
  capital('moz', 7, n("Maputo")),
  capital('mrt', 7, n("Nuakchot", { en: "Nouakchott" })),
  capital('mwi', 7, n("Lilongüe", { en: "Lilongwe" })),
  capital('mys', 7, n("Kuala Lumpur")),
  capital('nam', 7, n("Windhoek")),
  capital('ner', 7, n("Niamey")),
  capital('nga', 6, n("Abuya", { en: "Abuja" })),
  capital('nic', 7, n("Managua")),
  capital('nld', 6, n("Ámsterdam", { en: "Amsterdam" })),
  capital('nor', 6, n("Oslo")),
  capital('npl', 7, n("Katmandú", { en: "Kathmandu" })),
  capital('nzl', 6, n("Wellington")),
  capital('omn', 7, n("Mascate", { en: "Muscat" })),
  capital('pak', 7, n("Islamabad")),
  capital('pan', 7, n("Ciudad de Panamá", { en: "Panama City" })),
  capital('per', 6, n("Lima")),
  capital('phl', 7, n("Manila")),
  capital('png', 7, n("Port Moresby")),
  capital('pol', 6, n("Varsovia", { en: "Warsaw", ca: "Varsòvia" })),
  capital('prk', 7, n("Pionyang", { en: "Pyongyang" })),
  capital('prt', 6, n("Lisboa", { en: "Lisbon" })),
  capital('pry', 6, n("Asunción")),
  capital('pse', 7, n("Ramala", { en: "Ramallah" })),
  capital('qat', 7, n("Doha")),
  capital('rou', 7, n("Bucarest", { en: "Bucharest" })),
  capital('rus', 6, n("Moscú", { en: "Moscow", ca: "Moscou", eu: "Mosku" })),
  capital('rwa', 7, n("Kigali")),
  capital('sau', 7, n("Riad", { en: "Riyadh" })),
  capital('sdn', 7, n("Jartum", { en: "Khartoum" })),
  capital('sen', 7, n("Dakar")),
  capital('slb', 7, n("Honiara")),
  capital('sle', 7, n("Freetown")),
  capital('slv', 7, n("San Salvador")),
  capital('som', 7, n("Mogadiscio", { en: "Mogadishu" })),
  capital('srb', 7, n("Belgrado", { en: "Belgrade" })),
  capital('ssd', 7, n("Yuba", { en: "Juba" })),
  capital('sur', 7, n("Paramaribo")),
  capital('svk', 7, n("Bratislava")),
  capital('svn', 7, n("Liubliana", { en: "Ljubljana" })),
  capital('swe', 6, n("Estocolmo", { en: "Stockholm", ca: "Estocolm" })),
  capital('swz', 7, n("Mbabane")),
  capital('syr', 7, n("Damasco", { en: "Damascus" })),
  capital('tcd', 7, n("Yamena", { en: "N'Djamena" })),
  capital('tgo', 7, n("Lomé")),
  capital('tha', 7, n("Bangkok")),
  capital('tjk', 7, n("Dusambé", { en: "Dushanbe" })),
  capital('tkm', 7, n("Asjabad", { en: "Ashgabat" })),
  capital('tls', 7, n("Dili")),
  capital('tto', 7, n("Puerto España", { en: "Port of Spain" })),
  capital('tur', 6, n("Ankara")),
  capital('twn', 7, n("Taipéi", { en: "Taipei" })),
  capital('tza', 7, n("Dodoma")),
  capital('uga', 7, n("Kampala")),
  capital('ukr', 6, n("Kiev", { en: "Kyiv", ca: "Kíiv", eu: "Kyiv" })),
  capital('ury', 6, n("Montevideo")),
  capital('usa', 6, n("Washington D. C.", { en: "Washington, D.C." })),
  capital('uzb', 7, n("Taskent", { en: "Tashkent" })),
  capital('ven', 6, n("Caracas")),
  capital('vnm', 7, n("Hanói", { en: "Hanoi" })),
  capital('vut', 7, n("Port Vila")),
  capital('yem', 7, n("Saná", { en: "Sanaa" })),
  capital('zaf', 6, n("Pretoria"), { capitals: ["Pretoria", "Ciudad del Cabo", "Bloemfontein"] }),
  capital('zmb', 7, n("Lusaka")),
  capital('zwe', 7, n("Harare")),
];

// ─── Row helpers (keep the tables above terse) ──────────────────────────

function continent(id: string, mapRegionId: string, names: LocaleNames): GeoEntity {
  return { id, kind: 'continent', names, difficulty: 1, mapRegionId };
}
function community(id: string, names: LocaleNames): GeoEntity {
  // mapRegionId === id: communities resolve through their provinces at runtime.
  return { id, kind: 'community', names, difficulty: 1, mapRegionId: id };
}
function province(
  mapRegionId: string, difficulty: 4 | 5, parentId: string | undefined, names: LocaleNames
): GeoEntity {
  return { id: `province-${mapRegionId}`, kind: 'province', names, difficulty, parentId, mapRegionId };
}
function provinceCapital(provinceCode: string, difficulty: 6 | 7, names: LocaleNames): GeoEntity {
  return {
    id: `capital-province-${provinceCode}`,
    kind: 'province-capital',
    names,
    difficulty,
    parentId: `province-${provinceCode}`,
    mapRegionId: provinceCode,
    capitals: [names.es],
  };
}
function country(iso: string, difficulty: 4 | 5, parentId: string, names: LocaleNames): GeoEntity {
  return {
    id: `country-${iso}`,
    kind: 'country',
    names,
    difficulty,
    parentId,
    // ISO code == region id; for Russia this resolves to the generated
    // groups.rus pair (both Ural-clipped halves) at highlight time.
    mapRegionId: iso,
  };
}
function capital(
  iso: string, difficulty: 6 | 7, names: LocaleNames, extra?: { capitals?: string[] }
): GeoEntity {
  // capitals always lists every accepted spelling — defaulting to the Spanish
  // display name keeps single-capital entities uniform.
  return {
    id: `capital-${iso}`,
    kind: 'capital',
    names,
    difficulty,
    parentId: `country-${iso}`,
    mapRegionId: iso,
    capitals: extra?.capitals ?? [names.es],
  };
}

// ─── Banks ──────────────────────────────────────────────────────────────

/** All geo entities grouped by the exercise that asks them. */
export const GEO_BANKS: Record<'world-map' | 'spain-map', readonly GeoEntity[]> = {
  'world-map': GEO_ENTITIES.filter((e) =>
    e.kind === 'continent' || e.kind === 'country' || e.kind === 'capital'
  ),
  'spain-map': GEO_ENTITIES.filter((e) =>
    e.kind === 'community' || e.kind === 'province' || e.kind === 'province-capital'
  ),
};

/** The map-exercise family, derived from the banks — never hand-list. */
export type MapExerciseType = keyof typeof GEO_BANKS;

export const GEO_EXERCISE_TYPES: readonly MapExerciseType[] = Object.keys(GEO_BANKS) as MapExerciseType[];

const ENTITIES_BY_ID = new Map(GEO_ENTITIES.map((e) => [e.id, e]));

/**
 * True when `id` belongs to the static geo banks — the one cheap predicate the
 * word-side queries use to keep geo pseudo-words out of word budgets
 * (see getDueWords) while geo sessions keep their own queue (getDueGeoIds).
 */
export function isGeoEntityId(id: string): boolean {
  return ENTITIES_BY_ID.has(id);
}

/** Look up a geo entity by id (pseudo-Word.id == GeoEntity.id). */
export function getGeoEntity(id: string): GeoEntity | undefined {
  return ENTITIES_BY_ID.get(id);
}

/** Localized name with the locale fallback already applied by `n()`. */
export function geoName(entity: GeoEntity, language: Language): string {
  return entity.names[language] ?? entity.names.es;
}

export type { GeoEntity } from '$lib/types/geo-types';
