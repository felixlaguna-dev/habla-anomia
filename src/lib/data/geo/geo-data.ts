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
 *   World  1 = continents · 2 = memorable countries · 3 = other countries
 *          4 = capitals of tier-2 · 5 = capitals of tier-3
 *   Spain  1 = autonomous communities · 2 = memorable provinces · 3 = other
 *          provinces · 4 = capitals of tier-2 provinces (only where the
 *          capital's name differs from the province) · 5 = ditto tier-3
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

  // ── Spain · Tiers 2/3: provinces (50 + Ceuta + Melilla = 52) ──
  // Ceuta/Melilla have no parent community (autonomous cities).
  province('ce', 2, undefined, n('Ceuta')),
  province('ml', 2, undefined, n('Melilla')),
  province('vi', 2, 'community-pais-vasco', n('Álava', { eu: 'Araba' })),
  province('bi', 2, 'community-pais-vasco', n('Bizkaia', { ca: 'Biscaia' })),
  province('ss', 2, 'community-pais-vasco', n('Gipuzkoa')),
  province('m', 2, 'community-madrid', n('Madrid', { eu: 'Madril' })),
  province('b', 2, 'community-cataluna', n('Barcelona')),
  province('v', 2, 'community-valencia', n('Valencia', { ca: 'València' })),
  province('a', 2, 'community-valencia', n('Alicante', { ca: 'Alacant' })),
  province('mu', 2, 'community-murcia', n('Murcia', { ca: 'Múrcia', eu: 'Murtzia' })),
  province('se', 2, 'community-andalucia', n('Sevilla')),
  province('ma', 2, 'community-andalucia', n('Málaga')),
  province('gr', 2, 'community-andalucia', n('Granada')),
  province('co', 2, 'community-andalucia', n('Córdoba')),
  province('ca', 2, 'community-andalucia', n('Cádiz')),
  province('z', 2, 'community-aragon', n('Zaragoza')),
  province('c', 2, 'community-galicia', n('A Coruña')),
  province('po', 2, 'community-galicia', n('Pontevedra')),
  province('o', 2, 'community-asturias', n('Asturias', { ca: 'Astúries' })),
  province('s', 2, 'community-cantabria', n('Cantabria', { ca: 'Cantàbria' })),
  province('na', 2, 'community-navarra', n('Navarra', { ca: 'Navarra', eu: 'Nafarroa', en: 'Navarre' })),
  province('gi', 2, 'community-cataluna', n('Girona')),
  province('l', 2, 'community-cataluna', n('Lleida', { en: 'Lleida' })),
  province('pm', 2, 'community-baleares', n('Baleares', { ca: 'Illes Balears' })),
  province('gc', 2, 'community-canarias', n('Las Palmas')),
  province('tf', 2, 'community-canarias', n('Santa Cruz de Tenerife')),
  province('va', 2, 'community-cyl', n('Valladolid')),
  province('sa', 2, 'community-cyl', n('Salamanca')),
  province('al', 3, 'community-andalucia', n('Almería')),
  province('h', 3, 'community-andalucia', n('Huelva')),
  province('j', 3, 'community-andalucia', n('Jaén')),
  province('hu', 3, 'community-aragon', n('Huesca')),
  province('te', 3, 'community-aragon', n('Teruel')),
  province('ab', 3, 'community-clm', n('Albacete')),
  province('cr', 3, 'community-clm', n('Ciudad Real')),
  province('cu', 3, 'community-clm', n('Cuenca')),
  province('gu', 3, 'community-clm', n('Guadalajara')),
  province('to', 3, 'community-clm', n('Toledo')),
  province('av', 3, 'community-cyl', n('Ávila', { ca: 'Àvila' })),
  province('bu', 3, 'community-cyl', n('Burgos')),
  province('le', 3, 'community-cyl', n('León')),
  province('p', 3, 'community-cyl', n('Palencia')),
  province('sg', 3, 'community-cyl', n('Segovia')),
  province('so', 3, 'community-cyl', n('Soria')),
  province('za', 3, 'community-cyl', n('Zamora')),
  province('t', 3, 'community-cataluna', n('Tarragona')),
  province('cs', 3, 'community-valencia', n('Castellón', { ca: 'Castelló' })),
  province('ba', 3, 'community-extremadura', n('Badajoz')),
  province('cc', 3, 'community-extremadura', n('Cáceres')),
  province('lu', 3, 'community-galicia', n('Lugo')),
  province('or', 3, 'community-galicia', n('Ourense')),
  province('lo', 3, 'community-rioja', n('La Rioja', { ca: 'la Rioja', eu: 'Errioxa' })),

  // ── Spain · Tiers 4/5: provincial capitals whose name differs from the
  //    province (trivial same-name capitals ask nothing). Ceuta/Melilla never
  //    appear here by design. ──
  provinceCapital('vi', 4, n('Vitoria-Gasteiz', { eu: 'Gasteiz' })),
  provinceCapital('bi', 4, n('Bilbao', { eu: 'Bilbo' })),
  provinceCapital('ss', 4, n('Donostia-San Sebastián', { ca: 'Sant Sebastià', eu: 'Donostia', en: 'San Sebastián' })),
  provinceCapital('c', 4, n('Santiago de Compostela')),
  provinceCapital('o', 4, n('Oviedo')),
  provinceCapital('s', 4, n('Santander')),
  provinceCapital('na', 4, n('Pamplona', { eu: 'Iruña' })),
  provinceCapital('pm', 4, n('Palma')),
  provinceCapital('ba', 5, n('Mérida')),
  provinceCapital('lo', 5, n('Logroño')),

  // ── World · Tiers 2/3: countries (sovereign states in the 110m basemap) ──

  country('afg', 3, 'continent-asia', n("Afganistán", { ca: "Afganistan", eu: "Afganistan", en: "Afghanistan" })),
  country('ago', 3, 'continent-africa', n("Angola")),
  country('alb', 3, 'continent-europe', n("Albania", { ca: "Albània" })),
  country('are', 3, 'continent-asia', n("Emiratos Árabes Unidos", { ca: "Emirats Àrabs Units", eu: "Arabiar Emirerri Batuak", en: "United Arab Emirates" })),
  country('arg', 2, 'continent-south-america', n("Argentina")),
  country('arm', 3, 'continent-asia', n("Armenia", { ca: "Armènia" })),
  country('aus', 2, 'continent-oceania', n("Australia", { ca: "Austràlia" })),
  country('aut', 2, 'continent-europe', n("Austria", { ca: "Àustria" })),
  country('aze', 3, 'continent-asia', n("Azerbaiyán", { ca: "Azerbaidjan", eu: "Azerbaijan", en: "Azerbaijan" })),
  country('bdi', 3, 'continent-africa', n("Burundi")),
  country('bel', 2, 'continent-europe', n("Bélgica", { ca: "Bèlgica", eu: "Belgika", en: "Belgium" })),
  country('ben', 3, 'continent-africa', n("Benín", { eu: "Benin", en: "Benin" })),
  country('bfa', 3, 'continent-africa', n("Burkina Faso")),
  country('bgd', 3, 'continent-asia', n("Bangladés", { ca: "Bangladesh", eu: "Bangladesh", en: "Bangladesh" })),
  country('bgr', 3, 'continent-europe', n("Bulgaria", { ca: "Bulgària" })),
  country('bhs', 3, 'continent-north-america', n("Bahamas", { ca: "Bahames", eu: "Bahamak" })),
  country('bih', 3, 'continent-europe', n("Bosnia y Herzegovina", { ca: "Bòsnia i Hercegovina", eu: "Bosnia-Herzegovina", en: "Bosnia & Herzegovina" })),
  country('blr', 3, 'continent-europe', n("Bielorrusia", { ca: "Belarús", en: "Belarus" })),
  country('blz', 3, 'continent-north-america', n("Belice", { ca: "Belize", eu: "Belize", en: "Belize" })),
  country('bol', 2, 'continent-south-america', n("Bolivia", { ca: "Bolívia" })),
  country('bra', 2, 'continent-south-america', n("Brasil", { en: "Brazil" })),
  country('brn', 3, 'continent-asia', n("Brunéi", { ca: "Brunei", eu: "Brunei", en: "Brunei" })),
  country('btn', 3, 'continent-asia', n("Bután", { ca: "Bhutan", eu: "Bhutan", en: "Bhutan" })),
  country('bwa', 3, 'continent-africa', n("Botsuana", { ca: "Botswana", eu: "Botswana", en: "Botswana" })),
  country('caf', 3, 'continent-africa', n("República Centroafricana", { ca: "República Centreafricana", eu: "Afrika Erdiko Errepublika", en: "Central African Republic" })),
  country('can', 2, 'continent-north-america', n("Canadá", { ca: "Canadà", eu: "Kanada", en: "Canada" })),
  country('che', 2, 'continent-europe', n("Suiza", { ca: "Suïssa", eu: "Suitza", en: "Switzerland" })),
  country('chl', 2, 'continent-south-america', n("Chile", { ca: "Xile", eu: "Txile" })),
  country('chn', 2, 'continent-asia', n("China", { ca: "Xina", eu: "Txina" })),
  country('civ', 3, 'continent-africa', n("Côte d’Ivoire", { ca: "Costa d'Ivori", eu: "Boli Kosta", en: "Ivory Coast", es: "Costa de Marfil" })),
  country('cmr', 3, 'continent-africa', n("Camerún", { ca: "Camerun", eu: "Kamerun", en: "Cameroon" })),
  country('cod', 3, 'continent-africa', n("República Democrática del Congo", { ca: "República Democràtica del Congo", eu: "Kongoko Errepublika Demokratikoa", en: "Democratic Republic of the Congo" })),
  country('cog', 3, 'continent-africa', n("Congo", { ca: "Congo - Brazzaville", eu: "Kongo", en: "Congo - Brazzaville" })),
  country('col', 2, 'continent-south-america', n("Colombia", { ca: "Colòmbia", eu: "Kolonbia" })),
  country('cri', 3, 'continent-north-america', n("Costa Rica")),
  country('cub', 2, 'continent-north-america', n("Cuba", { eu: "Kuba" })),
  country('cyp', 3, 'continent-asia', n("Chipre", { ca: "Xipre", eu: "Zipre", en: "Cyprus" })),
  country('cze', 3, 'continent-europe', n("Chequia", { ca: "Txèquia", eu: "Txekia", en: "Czechia" })),
  country('deu', 2, 'continent-europe', n("Alemania", { ca: "Alemanya", en: "Germany" })),
  country('dji', 3, 'continent-africa', n("Yibuti", { ca: "Djibouti", eu: "Djibuti", en: "Djibouti" })),
  country('dnk', 2, 'continent-europe', n("Dinamarca", { eu: "Danimarka", en: "Denmark" })),
  country('dom', 3, 'continent-north-america', n("República Dominicana", { eu: "Dominikar Errepublika", en: "Dominican Republic" })),
  country('dza', 2, 'continent-africa', n("Argelia", { ca: "Algèria", eu: "Aljeria", en: "Algeria" })),
  country('ecu', 2, 'continent-south-america', n("Ecuador", { ca: "Equador", eu: "Ekuador" })),
  country('egy', 2, 'continent-africa', n("Egipto", { ca: "Egipte", en: "Egypt" })),
  country('eri', 3, 'continent-africa', n("Eritrea")),
  country('esp', 2, 'continent-europe', n("España", { ca: "Espanya", eu: "Espainia", en: "Spain" })),
  country('est', 3, 'continent-europe', n("Estonia", { ca: "Estònia" })),
  country('eth', 3, 'continent-africa', n("Etiopía", { ca: "Etiòpia", eu: "Etiopia", en: "Ethiopia" })),
  country('fin', 2, 'continent-europe', n("Finlandia", { ca: "Finlàndia", en: "Finland" })),
  country('fji', 3, 'continent-oceania', n("Fiyi", { ca: "Fiji", eu: "Fiji", en: "Fiji" })),
  country('fra', 2, 'continent-europe', n("Francia", { ca: "França", eu: "Frantzia", en: "France" })),
  country('gab', 3, 'continent-africa', n("Gabón", { ca: "Gabon", eu: "Gabon", en: "Gabon" })),
  country('gbr', 2, 'continent-europe', n("Reino Unido", { ca: "Regne Unit", eu: "Erresuma Batua", en: "United Kingdom" })),
  country('geo', 3, 'continent-asia', n("Georgia", { ca: "Geòrgia" })),
  country('gha', 3, 'continent-africa', n("Ghana")),
  country('gin', 3, 'continent-africa', n("Guinea", { eu: "Ginea" })),
  country('gmb', 3, 'continent-africa', n("Gambia", { ca: "Gàmbia" })),
  country('gnb', 3, 'continent-africa', n("Guinea-Bisáu", { ca: "Guinea Bissau", eu: "Ginea Bissau", en: "Guinea-Bissau" })),
  country('gnq', 3, 'continent-africa', n("Guinea Ecuatorial", { ca: "Guinea Equatorial", eu: "Ekuatore Ginea", en: "Equatorial Guinea" })),
  country('grc', 2, 'continent-europe', n("Grecia", { ca: "Grècia", eu: "Grezia", en: "Greece" })),
  country('gtm', 3, 'continent-north-america', n("Guatemala")),
  country('guy', 3, 'continent-south-america', n("Guyana")),
  country('hnd', 3, 'continent-north-america', n("Honduras", { ca: "Hondures" })),
  country('hrv', 3, 'continent-europe', n("Croacia", { ca: "Croàcia", eu: "Kroazia", en: "Croatia" })),
  country('hti', 3, 'continent-north-america', n("Haití", { eu: "Haiti", en: "Haiti" })),
  country('hun', 3, 'continent-europe', n("Hungría", { ca: "Hongria", eu: "Hungaria", en: "Hungary" })),
  country('idn', 3, 'continent-asia', n("Indonesia", { ca: "Indonèsia" })),
  country('ind', 2, 'continent-asia', n("India", { ca: "Índia" })),
  country('irl', 2, 'continent-europe', n("Irlanda", { en: "Ireland" })),
  country('irn', 3, 'continent-asia', n("Irán", { ca: "Iran", eu: "Iran", en: "Iran" })),
  country('irq', 3, 'continent-asia', n("Irak", { ca: "Iraq", en: "Iraq" })),
  country('isl', 3, 'continent-europe', n("Islandia", { ca: "Islàndia", en: "Iceland" })),
  country('isr', 3, 'continent-asia', n("Israel")),
  country('ita', 2, 'continent-europe', n("Italia", { ca: "Itàlia", en: "Italy" })),
  country('jam', 3, 'continent-north-america', n("Jamaica", { eu: "Jamaika" })),
  country('jor', 3, 'continent-asia', n("Jordania", { ca: "Jordània", en: "Jordan" })),
  country('jpn', 2, 'continent-asia', n("Japón", { ca: "Japó", eu: "Japonia", en: "Japan" })),
  country('kaz', 3, 'continent-asia', n("Kazajistán", { ca: "Kazakhstan", eu: "Kazakhstan", en: "Kazakhstan" })),
  country('ken', 3, 'continent-africa', n("Kenia", { ca: "Kenya", eu: "Kenya", en: "Kenya" })),
  country('kgz', 3, 'continent-asia', n("Kirguistán", { ca: "Kirguizstan", eu: "Kirgizistan", en: "Kyrgyzstan" })),
  country('khm', 3, 'continent-asia', n("Camboya", { ca: "Cambodja", eu: "Kanbodia", en: "Cambodia" })),
  country('kor', 3, 'continent-asia', n("Corea del Sur", { ca: "Corea del Sud", eu: "Hego Korea", en: "South Korea" })),
  country('kos', 3, 'continent-europe', n("Kosovo")),
  country('kwt', 3, 'continent-asia', n("Kuwait")),
  country('lao', 3, 'continent-asia', n("Laos", { ca: "Lao" })),
  country('lbn', 3, 'continent-asia', n("Líbano", { ca: "Líban", eu: "Libano", en: "Lebanon" })),
  country('lbr', 3, 'continent-africa', n("Liberia", { ca: "Libèria" })),
  country('lby', 3, 'continent-africa', n("Libia", { ca: "Líbia", en: "Libya" })),
  country('lka', 3, 'continent-asia', n("Sri Lanka")),
  country('lso', 3, 'continent-africa', n("Lesoto", { ca: "Lesotho", eu: "Lesotho", en: "Lesotho" })),
  country('ltu', 3, 'continent-europe', n("Lituania", { ca: "Lituània", en: "Lithuania" })),
  country('lux', 3, 'continent-europe', n("Luxemburgo", { ca: "Luxemburg", eu: "Luxenburgo", en: "Luxembourg" })),
  country('lva', 3, 'continent-europe', n("Letonia", { ca: "Letònia", en: "Latvia" })),
  country('mar', 2, 'continent-africa', n("Marruecos", { ca: "Marroc", eu: "Maroko", en: "Morocco" })),
  country('mda', 3, 'continent-europe', n("Moldavia", { ca: "Moldàvia", en: "Moldova" })),
  country('mdg', 3, 'continent-africa', n("Madagascar", { eu: "Madagaskar" })),
  country('mex', 2, 'continent-north-america', n("México", { ca: "Mèxic", eu: "Mexiko", en: "Mexico" })),
  country('mkd', 3, 'continent-europe', n("Macedonia del Norte", { ca: "Macedònia del Nord", eu: "Ipar Mazedonia", en: "North Macedonia" })),
  country('mli', 3, 'continent-africa', n("Mali")),
  country('mmr', 3, 'continent-asia', n("Myanmar (Birmania)", { ca: "Myanmar (Birmània)", en: "Myanmar (Burma)" })),
  country('mne', 3, 'continent-europe', n("Montenegro")),
  country('mng', 3, 'continent-asia', n("Mongolia", { ca: "Mongòlia" })),
  country('moz', 3, 'continent-africa', n("Mozambique", { ca: "Moçambic", eu: "Mozambike" })),
  country('mrt', 3, 'continent-africa', n("Mauritania", { ca: "Mauritània" })),
  country('mwi', 3, 'continent-africa', n("Malaui", { ca: "Malawi", eu: "Malawi", en: "Malawi" })),
  country('mys', 3, 'continent-asia', n("Malasia", { ca: "Malàisia", eu: "Malaysia", en: "Malaysia" })),
  country('nam', 3, 'continent-africa', n("Namibia", { ca: "Namíbia" })),
  country('ner', 3, 'continent-africa', n("Níger", { eu: "Niger", en: "Niger" })),
  country('nga', 2, 'continent-africa', n("Nigeria", { ca: "Nigèria" })),
  country('nic', 3, 'continent-north-america', n("Nicaragua", { eu: "Nikaragua" })),
  country('nld', 2, 'continent-europe', n("Países Bajos", { ca: "Països Baixos", eu: "Herbehereak", en: "Netherlands" })),
  country('nor', 2, 'continent-europe', n("Noruega", { eu: "Norvegia", en: "Norway" })),
  country('npl', 3, 'continent-asia', n("Nepal")),
  country('nzl', 2, 'continent-oceania', n("Nueva Zelanda", { ca: "Nova Zelanda", eu: "Zeelanda Berria", en: "New Zealand" })),
  country('omn', 3, 'continent-asia', n("Omán", { ca: "Oman", eu: "Oman", en: "Oman" })),
  country('pak', 3, 'continent-asia', n("Pakistán", { ca: "Pakistan", eu: "Pakistan", en: "Pakistan" })),
  country('pan', 3, 'continent-north-america', n("Panamá", { ca: "Panamà", eu: "Panama", en: "Panama" })),
  country('per', 2, 'continent-south-america', n("Perú", { eu: "Peru", en: "Peru" })),
  country('phl', 3, 'continent-asia', n("Filipinas", { ca: "Filipines", eu: "Filipinak", en: "Philippines" })),
  country('png', 3, 'continent-oceania', n("Papúa Nueva Guinea", { ca: "Papua Nova Guinea", eu: "Papua Ginea Berria", en: "Papua New Guinea" })),
  country('pol', 2, 'continent-europe', n("Polonia", { ca: "Polònia", en: "Poland" })),
  country('prk', 3, 'continent-asia', n("Corea del Norte", { ca: "Corea del Nord", eu: "Ipar Korea", en: "North Korea" })),
  country('prt', 2, 'continent-europe', n("Portugal")),
  country('pry', 2, 'continent-south-america', n("Paraguay", { ca: "Paraguai", eu: "Paraguai" })),
  country('pse', 3, 'continent-asia', n("Territorios Palestinos", { ca: "Palestina", eu: "Palestinar Lurralde Okupatuak", en: "Palestine", es: "Palestina" })),
  country('qat', 3, 'continent-asia', n("Catar", { ca: "Qatar", eu: "Qatar", en: "Qatar" })),
  country('rou', 3, 'continent-europe', n("Rumanía", { ca: "Romania", eu: "Errumania", en: "Romania" })),
  country('rus', 2, 'continent-europe', n("Rusia", { ca: "Rússia", eu: "Errusia", en: "Russia" })),
  country('rwa', 3, 'continent-africa', n("Ruanda", { en: "Rwanda" })),
  country('sau', 3, 'continent-asia', n("Arabia Saudí", { ca: "Aràbia Saudí", eu: "Saudi Arabia", en: "Saudi Arabia" })),
  country('sdn', 3, 'continent-africa', n("Sudán", { ca: "Sudan", eu: "Sudan", en: "Sudan" })),
  country('sen', 3, 'continent-africa', n("Senegal")),
  country('slb', 3, 'continent-oceania', n("Islas Salomón", { ca: "Illes Salomó", eu: "Salomon Uharteak", en: "Solomon Islands" })),
  country('sle', 3, 'continent-africa', n("Sierra Leona", { ca: "Sierra Leone", en: "Sierra Leone" })),
  country('slv', 3, 'continent-north-america', n("El Salvador")),
  country('som', 3, 'continent-africa', n("Somalia", { ca: "Somàlia" })),
  country('srb', 3, 'continent-europe', n("Serbia", { ca: "Sèrbia" })),
  country('ssd', 3, 'continent-africa', n("Sudán del Sur", { ca: "Sudan del Sud", eu: "Hego Sudan", en: "South Sudan" })),
  country('sur', 3, 'continent-south-america', n("Surinam", { en: "Suriname" })),
  country('svk', 3, 'continent-europe', n("Eslovaquia", { ca: "Eslovàquia", eu: "Eslovakia", en: "Slovakia" })),
  country('svn', 3, 'continent-europe', n("Eslovenia", { ca: "Eslovènia", en: "Slovenia" })),
  country('swe', 2, 'continent-europe', n("Suecia", { ca: "Suècia", eu: "Suedia", en: "Sweden" })),
  country('swz', 3, 'continent-africa', n("Esuatini", { ca: "Eswatini", eu: "Swazilandia", en: "Eswatini" })),
  country('syr', 3, 'continent-asia', n("Siria", { ca: "Síria", en: "Syria" })),
  country('tcd', 3, 'continent-africa', n("Chad", { ca: "Txad", eu: "Txad" })),
  country('tgo', 3, 'continent-africa', n("Togo")),
  country('tha', 3, 'continent-asia', n("Tailandia", { ca: "Tailàndia", eu: "Thailandia", en: "Thailand" })),
  country('tjk', 3, 'continent-asia', n("Tayikistán", { ca: "Tadjikistan", eu: "Tajikistan", en: "Tajikistan" })),
  country('tkm', 3, 'continent-asia', n("Turkmenistán", { ca: "Turkmenistan", eu: "Turkmenistan", en: "Turkmenistan" })),
  country('tls', 3, 'continent-asia', n("Timor-Leste", { eu: "Ekialdeko Timor" })),
  country('tto', 3, 'continent-north-america', n("Trinidad y Tobago", { ca: "Trinidad i Tobago", eu: "Trinidad eta Tobago", en: "Trinidad & Tobago" })),
  country('tun', 3, 'continent-africa', n("Túnez", { ca: "Tunísia", eu: "Tunisia", en: "Tunisia" })),
  country('tur', 2, 'continent-asia', n("Turquía", { ca: "Turquia", eu: "Turkia", en: "Türkiye" })),
  country('twn', 3, 'continent-asia', n("Taiwán", { ca: "Taiwan", eu: "Taiwan", en: "Taiwan" })),
  country('tza', 3, 'continent-africa', n("Tanzania", { ca: "Tanzània" })),
  country('uga', 3, 'continent-africa', n("Uganda")),
  country('ukr', 2, 'continent-europe', n("Ucrania", { ca: "Ucraïna", eu: "Ukraina", en: "Ukraine" })),
  country('ury', 2, 'continent-south-america', n("Uruguay", { ca: "Uruguai", eu: "Uruguai" })),
  country('usa', 2, 'continent-north-america', n("Estados Unidos", { ca: "Estats Units", eu: "Ameriketako Estatu Batuak", en: "United States" })),
  country('uzb', 3, 'continent-asia', n("Uzbekistán", { ca: "Uzbekistan", eu: "Uzbekistan", en: "Uzbekistan" })),
  country('ven', 2, 'continent-south-america', n("Venezuela", { ca: "Veneçuela" })),
  country('vnm', 3, 'continent-asia', n("Vietnam")),
  country('vut', 3, 'continent-oceania', n("Vanuatu")),
  country('yem', 3, 'continent-asia', n("Yemen", { ca: "Iemen" })),
  country('zaf', 2, 'continent-africa', n("Sudáfrica", { ca: "Sud-àfrica", eu: "Hegoafrika", en: "South Africa" })),
  country('zmb', 3, 'continent-africa', n("Zambia", { ca: "Zàmbia" })),
  country('zwe', 3, 'continent-africa', n("Zimbabue", { ca: "Zimbàbue", eu: "Zimbabwe", en: "Zimbabwe" })),

  // ── World · Tiers 4/5: capitals (one entity per country; countries whose
  //    capital shares the Spanish country name — Kuwait, Luxemburgo, Túnez,
  //    Yibuti — are omitted as trivial) ──
  capital('afg', 5, n("Kabul")),
  capital('ago', 5, n("Luanda")),
  capital('alb', 5, n("Tirana")),
  capital('are', 5, n("Abu Dabi", { en: "Abu Dhabi" })),
  capital('arg', 4, n("Buenos Aires")),
  capital('arm', 5, n("Ereván", { en: "Yerevan", ca: "Erevan" })),
  capital('aus', 4, n("Canberra")),
  capital('aut', 4, n("Viena", { en: "Vienna" })),
  capital('aze', 5, n("Bakú", { en: "Baku" })),
  capital('bdi', 5, n("Guitega", { ca: "Gitega", en: "Gitega" }), { capitals: ["Guitega", "Bujumbura"] }),
  capital('bel', 4, n("Bruselas", { ca: "Brussel·les", en: "Brussels", eu: "Brusela" })),
  capital('ben', 5, n("Porto-Novo")),
  capital('bfa', 5, n("Uagadugú", { en: "Ouagadougou" })),
  capital('bgd', 5, n("Daca", { en: "Dhaka" })),
  capital('bgr', 5, n("Sofía", { en: "Sofia" })),
  capital('bhs', 5, n("Nasáu")),
  capital('bih', 5, n("Sarajevo")),
  capital('blr', 5, n("Minsk")),
  capital('blz', 5, n("Belmopán")),
  capital('bol', 4, n("Sucre"), { capitals: ["Sucre", "La Paz"] }),
  capital('bra', 4, n("Brasilia", { ca: "Brasília", eu: "Brasília", en: "Brasília" })),
  capital('brn', 5, n("Bandar Seri Begawan")),
  capital('btn', 5, n("Timbu", { en: "Thimphu" })),
  capital('bwa', 5, n("Gaborone")),
  capital('caf', 5, n("Bangui")),
  capital('can', 4, n("Ottawa")),
  capital('che', 4, n("Berna", { en: "Bern" })),
  capital('chl', 4, n("Santiago")),
  capital('chn', 4, n("Pekín", { en: "Beijing", ca: "Pequín", eu: "Pekin" })),
  capital('civ', 5, n("Yamusukro", { en: "Yamoussoukro" })),
  capital('cmr', 5, n("Yaundé", { en: "Yaoundé" })),
  capital('cod', 5, n("Kinsasa", { en: "Kinshasa" })),
  capital('cog', 5, n("Brazzaville")),
  capital('col', 4, n("Bogotá")),
  capital('cri', 5, n("San José")),
  capital('cub', 4, n("La Habana", { en: "Havana" })),
  capital('cyp', 5, n("Nicosia")),
  capital('cze', 5, n("Praga", { en: "Prague" })),
  capital('deu', 4, n("Berlín", { en: "Berlin" })),
  capital('dnk', 4, n("Copenhague", { ca: "Copenhaguen", en: "Copenhagen", eu: "Kopenhage" })),
  capital('dom', 5, n("Santo Domingo")),
  capital('dza', 4, n("Argel", { ca: "Alger", en: "Algiers", eu: "Aljer" })),
  capital('ecu', 4, n("Quito")),
  capital('egy', 4, n("El Cairo", { ca: "el Caire", en: "Cairo", eu: "Kairo" })),
  capital('eri', 5, n("Asmara")),
  capital('esp', 4, n("Madrid")),
  capital('est', 5, n("Tallin", { en: "Tallinn" })),
  capital('eth', 5, n("Adís Abeba", { en: "Addis Ababa", ca: "Addis Abeba" })),
  capital('fin', 4, n("Helsinki")),
  capital('fji', 5, n("Suva")),
  capital('fra', 4, n("París", { en: "Paris", eu: "Paris" })),
  capital('gab', 5, n("Libreville")),
  capital('gbr', 4, n("Londres", { en: "London" })),
  capital('geo', 5, n("Tiflis", { en: "Tbilisi" })),
  capital('gha', 5, n("Acra", { en: "Accra" })),
  capital('gin', 5, n("Conakri")),
  capital('gmb', 5, n("Banjul")),
  capital('gnb', 5, n("Bisáu", { en: "Bissau" })),
  capital('gnq', 5, n("Malabo")),
  capital('grc', 4, n("Atenas", { ca: "Atenes", en: "Athens" })),
  capital('gtm', 5, n("Ciudad de Guatemala", { en: "Guatemala City" })),
  capital('guy', 5, n("Georgetown")),
  capital('hnd', 5, n("Tegucigalpa")),
  capital('hrv', 5, n("Zagreb")),
  capital('hti', 5, n("Puerto Príncipe", { en: "Port-au-Prince" })),
  capital('hun', 5, n("Budapest")),
  capital('idn', 5, n("Yakarta", { en: "Jakarta" })),
  capital('ind', 4, n("Nueva Delhi", { en: "New Delhi" })),
  capital('irl', 4, n("Dublín", { en: "Dublin" })),
  capital('irn', 5, n("Teherán", { en: "Tehran" })),
  capital('irq', 5, n("Bagdad", { en: "Baghdad" })),
  capital('isl', 5, n("Reikiavik", { en: "Reykjavík", ca: "Reykjavík" })),
  capital('isr', 5, n("Jerusalén", { en: "Jerusalem", ca: "Jerusalem", eu: "Jerusalem" })),
  capital('ita', 4, n("Roma", { en: "Rome" })),
  capital('jam', 5, n("Kingston")),
  capital('jor', 5, n("Amán")),
  capital('jpn', 4, n("Tokio", { en: "Tokyo", ca: "Tòquio" })),
  capital('kaz', 5, n("Astaná", { en: "Astana" })),
  capital('ken', 5, n("Nairobi")),
  capital('kgz', 5, n("Biskek", { en: "Bishkek" })),
  capital('khm', 5, n("Nom Pen", { en: "Phnom Penh" })),
  capital('kor', 5, n("Seúl", { en: "Seoul", ca: "Seül", eu: "Seul" })),
  capital('kos', 5, n("Pristina")),
  capital('lao', 5, n("Vientián", { en: "Vientiane" })),
  capital('lbn', 5, n("Beirut")),
  capital('lbr', 5, n("Monrovia")),
  capital('lby', 5, n("Trípoli", { en: "Tripoli" })),
  capital('lka', 5, n("Colombo"), { capitals: ["Colombo", "Sri Jayawardenapura Kotte"] }),
  capital('lso', 5, n("Maseru")),
  capital('ltu', 5, n("Vilna", { en: "Vilnius" })),
  capital('lva', 5, n("Riga")),
  capital('mar', 4, n("Rabat")),
  capital('mda', 5, n("Chisináu", { en: "Chișinău" })),
  capital('mdg', 5, n("Antananarivo")),
  capital('mex', 4, n("Ciudad de México", { en: "Mexico City", ca: "Ciutat de Mèxic" })),
  capital('mkd', 5, n("Skopie", { en: "Skopje" })),
  capital('mli', 5, n("Bamako")),
  capital('mmr', 5, n("Naipyidó", { en: "Naypyidaw" })),
  capital('mne', 5, n("Podgorica")),
  capital('mng', 5, n("Ulán Bator", { en: "Ulaanbaatar" })),
  capital('moz', 5, n("Maputo")),
  capital('mrt', 5, n("Nuakchot", { en: "Nouakchott" })),
  capital('mwi', 5, n("Lilongüe", { en: "Lilongwe" })),
  capital('mys', 5, n("Kuala Lumpur")),
  capital('nam', 5, n("Windhoek")),
  capital('ner', 5, n("Niamey")),
  capital('nga', 4, n("Abuya", { en: "Abuja" })),
  capital('nic', 5, n("Managua")),
  capital('nld', 4, n("Ámsterdam", { en: "Amsterdam" })),
  capital('nor', 4, n("Oslo")),
  capital('npl', 5, n("Katmandú", { en: "Kathmandu" })),
  capital('nzl', 4, n("Wellington")),
  capital('omn', 5, n("Mascate", { en: "Muscat" })),
  capital('pak', 5, n("Islamabad")),
  capital('pan', 5, n("Ciudad de Panamá", { en: "Panama City" })),
  capital('per', 4, n("Lima")),
  capital('phl', 5, n("Manila")),
  capital('png', 5, n("Port Moresby")),
  capital('pol', 4, n("Varsovia", { en: "Warsaw", ca: "Varsòvia" })),
  capital('prk', 5, n("Pionyang", { en: "Pyongyang" })),
  capital('prt', 4, n("Lisboa", { en: "Lisbon" })),
  capital('pry', 4, n("Asunción")),
  capital('pse', 5, n("Ramala", { en: "Ramallah" })),
  capital('qat', 5, n("Doha")),
  capital('rou', 5, n("Bucarest", { en: "Bucharest" })),
  capital('rus', 4, n("Moscú", { en: "Moscow", ca: "Moscou", eu: "Mosku" })),
  capital('rwa', 5, n("Kigali")),
  capital('sau', 5, n("Riad", { en: "Riyadh" })),
  capital('sdn', 5, n("Jartum", { en: "Khartoum" })),
  capital('sen', 5, n("Dakar")),
  capital('slb', 5, n("Honiara")),
  capital('sle', 5, n("Freetown")),
  capital('slv', 5, n("San Salvador")),
  capital('som', 5, n("Mogadiscio", { en: "Mogadishu" })),
  capital('srb', 5, n("Belgrado", { en: "Belgrade" })),
  capital('ssd', 5, n("Yuba", { en: "Juba" })),
  capital('sur', 5, n("Paramaribo")),
  capital('svk', 5, n("Bratislava")),
  capital('svn', 5, n("Liubliana", { en: "Ljubljana" })),
  capital('swe', 4, n("Estocolmo", { en: "Stockholm", ca: "Estocolm" })),
  capital('swz', 5, n("Mbabane")),
  capital('syr', 5, n("Damasco", { en: "Damascus" })),
  capital('tcd', 5, n("Yamena", { en: "N'Djamena" })),
  capital('tgo', 5, n("Lomé")),
  capital('tha', 5, n("Bangkok")),
  capital('tjk', 5, n("Dusambé", { en: "Dushanbe" })),
  capital('tkm', 5, n("Asjabad", { en: "Ashgabat" })),
  capital('tls', 5, n("Dili")),
  capital('tto', 5, n("Puerto España", { en: "Port of Spain" })),
  capital('tur', 4, n("Ankara")),
  capital('twn', 5, n("Taipéi", { en: "Taipei" })),
  capital('tza', 5, n("Dodoma")),
  capital('uga', 5, n("Kampala")),
  capital('ukr', 4, n("Kiev", { en: "Kyiv", ca: "Kíiv", eu: "Kyiv" })),
  capital('ury', 4, n("Montevideo")),
  capital('usa', 4, n("Washington D. C.", { en: "Washington, D.C." })),
  capital('uzb', 5, n("Taskent", { en: "Tashkent" })),
  capital('ven', 4, n("Caracas")),
  capital('vnm', 5, n("Hanói", { en: "Hanoi" })),
  capital('vut', 5, n("Port Vila")),
  capital('yem', 5, n("Saná", { en: "Sanaa" })),
  capital('zaf', 4, n("Pretoria"), { capitals: ["Pretoria", "Ciudad del Cabo", "Bloemfontein"] }),
  capital('zmb', 5, n("Lusaka")),
  capital('zwe', 5, n("Harare")),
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
  mapRegionId: string, difficulty: 2 | 3, parentId: string | undefined, names: LocaleNames
): GeoEntity {
  return { id: `province-${mapRegionId}`, kind: 'province', names, difficulty, parentId, mapRegionId };
}
function provinceCapital(provinceCode: string, difficulty: 4 | 5, names: LocaleNames): GeoEntity {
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
function country(iso: string, difficulty: 2 | 3, parentId: string, names: LocaleNames): GeoEntity {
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
  iso: string, difficulty: 4 | 5, names: LocaleNames, extra?: { capitals?: string[] }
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
