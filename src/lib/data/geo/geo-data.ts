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

const n = (es: string, o: Partial<LocaleNames> = {}): LocaleNames => ({
  es,
  ca: o.ca ?? es,
  eu: o.eu ?? es,
  en: o.en ?? es,
});

/** Region id that highlights BOTH Ural-clipped halves of Russia. */
const groups = { rus: 'rus' } as const;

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
  provinceCapital('capital-province-vi', 4, 'province-vi', 'vi', n('Vitoria-Gasteiz', { eu: 'Gasteiz' })),
  provinceCapital('capital-province-bi', 4, 'province-bi', 'bi', n('Bilbao', { eu: 'Bilbo' })),
  provinceCapital('capital-province-ss', 4, 'province-ss', 'ss', n('Donostia-San Sebastián', { ca: 'Sant Sebastià', eu: 'Donostia', en: 'San Sebastián' })),
  provinceCapital('capital-province-c', 4, 'province-c', 'c', n('Santiago de Compostela')),
  provinceCapital('capital-province-o', 4, 'province-o', 'o', n('Oviedo')),
  provinceCapital('capital-province-s', 4, 'province-s', 's', n('Santander')),
  provinceCapital('capital-province-na', 4, 'province-na', 'na', n('Pamplona', { eu: 'Iruña' })),
  provinceCapital('capital-province-pm', 4, 'province-pm', 'pm', n('Palma')),
  provinceCapital('capital-province-ba', 5, 'province-ba', 'ba', n('Mérida')),
  provinceCapital('capital-province-lo', 5, 'province-lo', 'lo', n('Logroño')),

  // ── World · Tiers 2/3: countries (sovereign states in the 110m basemap) ──

  country('afg', 3, 'continent-asia', 'afg', n("Afganistán", { ca: "Afganistan", eu: "Afganistan", en: "Afghanistan" })),
  country('ago', 3, 'continent-africa', 'ago', n("Angola")),
  country('alb', 3, 'continent-europe', 'alb', n("Albania", { ca: "Albània" })),
  country('are', 3, 'continent-asia', 'are', n("Emiratos Árabes Unidos", { ca: "Emirats Àrabs Units", eu: "Arabiar Emirerri Batuak", en: "United Arab Emirates" })),
  country('arg', 2, 'continent-south-america', 'arg', n("Argentina")),
  country('arm', 3, 'continent-asia', 'arm', n("Armenia", { ca: "Armènia" })),
  country('aus', 2, 'continent-oceania', 'aus', n("Australia", { ca: "Austràlia" })),
  country('aut', 2, 'continent-europe', 'aut', n("Austria", { ca: "Àustria" })),
  country('aze', 3, 'continent-asia', 'aze', n("Azerbaiyán", { ca: "Azerbaidjan", eu: "Azerbaijan", en: "Azerbaijan" })),
  country('bdi', 3, 'continent-africa', 'bdi', n("Burundi")),
  country('bel', 2, 'continent-europe', 'bel', n("Bélgica", { ca: "Bèlgica", eu: "Belgika", en: "Belgium" })),
  country('ben', 3, 'continent-africa', 'ben', n("Benín", { eu: "Benin", en: "Benin" })),
  country('bfa', 3, 'continent-africa', 'bfa', n("Burkina Faso")),
  country('bgd', 3, 'continent-asia', 'bgd', n("Bangladés", { ca: "Bangladesh", eu: "Bangladesh", en: "Bangladesh" })),
  country('bgr', 3, 'continent-europe', 'bgr', n("Bulgaria", { ca: "Bulgària" })),
  country('bhs', 3, 'continent-north-america', 'bhs', n("Bahamas", { ca: "Bahames", eu: "Bahamak" })),
  country('bih', 3, 'continent-europe', 'bih', n("Bosnia y Herzegovina", { ca: "Bòsnia i Hercegovina", eu: "Bosnia-Herzegovina", en: "Bosnia & Herzegovina" })),
  country('blr', 3, 'continent-europe', 'blr', n("Bielorrusia", { ca: "Belarús", en: "Belarus" })),
  country('blz', 3, 'continent-north-america', 'blz', n("Belice", { ca: "Belize", eu: "Belize", en: "Belize" })),
  country('bol', 2, 'continent-south-america', 'bol', n("Bolivia", { ca: "Bolívia" })),
  country('bra', 2, 'continent-south-america', 'bra', n("Brasil", { en: "Brazil" })),
  country('brn', 3, 'continent-asia', 'brn', n("Brunéi", { ca: "Brunei", eu: "Brunei", en: "Brunei" })),
  country('btn', 3, 'continent-asia', 'btn', n("Bután", { ca: "Bhutan", eu: "Bhutan", en: "Bhutan" })),
  country('bwa', 3, 'continent-africa', 'bwa', n("Botsuana", { ca: "Botswana", eu: "Botswana", en: "Botswana" })),
  country('caf', 3, 'continent-africa', 'caf', n("República Centroafricana", { ca: "República Centreafricana", eu: "Afrika Erdiko Errepublika", en: "Central African Republic" })),
  country('can', 2, 'continent-north-america', 'can', n("Canadá", { ca: "Canadà", eu: "Kanada", en: "Canada" })),
  country('che', 2, 'continent-europe', 'che', n("Suiza", { ca: "Suïssa", eu: "Suitza", en: "Switzerland" })),
  country('chl', 2, 'continent-south-america', 'chl', n("Chile", { ca: "Xile", eu: "Txile" })),
  country('chn', 2, 'continent-asia', 'chn', n("China", { ca: "Xina", eu: "Txina" })),
  country('civ', 3, 'continent-africa', 'civ', n("Côte d’Ivoire", { ca: "Costa d'Ivori", eu: "Boli Kosta", en: "Ivory Coast", es: "Costa de Marfil" })),
  country('cmr', 3, 'continent-africa', 'cmr', n("Camerún", { ca: "Camerun", eu: "Kamerun", en: "Cameroon" })),
  country('cod', 3, 'continent-africa', 'cod', n("República Democrática del Congo", { ca: "República Democràtica del Congo", eu: "Kongoko Errepublika Demokratikoa", en: "Democratic Republic of the Congo" })),
  country('cog', 3, 'continent-africa', 'cog', n("Congo", { ca: "Congo - Brazzaville", eu: "Kongo", en: "Congo - Brazzaville" })),
  country('col', 2, 'continent-south-america', 'col', n("Colombia", { ca: "Colòmbia", eu: "Kolonbia" })),
  country('cri', 3, 'continent-north-america', 'cri', n("Costa Rica")),
  country('cub', 2, 'continent-north-america', 'cub', n("Cuba", { eu: "Kuba" })),
  country('cyp', 3, 'continent-asia', 'cyp', n("Chipre", { ca: "Xipre", eu: "Zipre", en: "Cyprus" })),
  country('cze', 3, 'continent-europe', 'cze', n("Chequia", { ca: "Txèquia", eu: "Txekia", en: "Czechia" })),
  country('deu', 2, 'continent-europe', 'deu', n("Alemania", { ca: "Alemanya", en: "Germany" })),
  country('dji', 3, 'continent-africa', 'dji', n("Yibuti", { ca: "Djibouti", eu: "Djibuti", en: "Djibouti" })),
  country('dnk', 2, 'continent-europe', 'dnk', n("Dinamarca", { eu: "Danimarka", en: "Denmark" })),
  country('dom', 3, 'continent-north-america', 'dom', n("República Dominicana", { eu: "Dominikar Errepublika", en: "Dominican Republic" })),
  country('dza', 2, 'continent-africa', 'dza', n("Argelia", { ca: "Algèria", eu: "Aljeria", en: "Algeria" })),
  country('ecu', 2, 'continent-south-america', 'ecu', n("Ecuador", { ca: "Equador", eu: "Ekuador" })),
  country('egy', 2, 'continent-africa', 'egy', n("Egipto", { ca: "Egipte", en: "Egypt" })),
  country('eri', 3, 'continent-africa', 'eri', n("Eritrea")),
  country('esp', 2, 'continent-europe', 'esp', n("España", { ca: "Espanya", eu: "Espainia", en: "Spain" })),
  country('est', 3, 'continent-europe', 'est', n("Estonia", { ca: "Estònia" })),
  country('eth', 3, 'continent-africa', 'eth', n("Etiopía", { ca: "Etiòpia", eu: "Etiopia", en: "Ethiopia" })),
  country('fin', 2, 'continent-europe', 'fin', n("Finlandia", { ca: "Finlàndia", en: "Finland" })),
  country('fji', 3, 'continent-oceania', 'fji', n("Fiyi", { ca: "Fiji", eu: "Fiji", en: "Fiji" })),
  country('fra', 2, 'continent-europe', 'fra', n("Francia", { ca: "França", eu: "Frantzia", en: "France" })),
  country('gab', 3, 'continent-africa', 'gab', n("Gabón", { ca: "Gabon", eu: "Gabon", en: "Gabon" })),
  country('gbr', 2, 'continent-europe', 'gbr', n("Reino Unido", { ca: "Regne Unit", eu: "Erresuma Batua", en: "United Kingdom" })),
  country('geo', 3, 'continent-asia', 'geo', n("Georgia", { ca: "Geòrgia" })),
  country('gha', 3, 'continent-africa', 'gha', n("Ghana")),
  country('gin', 3, 'continent-africa', 'gin', n("Guinea", { eu: "Ginea" })),
  country('gmb', 3, 'continent-africa', 'gmb', n("Gambia", { ca: "Gàmbia" })),
  country('gnb', 3, 'continent-africa', 'gnb', n("Guinea-Bisáu", { ca: "Guinea Bissau", eu: "Ginea Bissau", en: "Guinea-Bissau" })),
  country('gnq', 3, 'continent-africa', 'gnq', n("Guinea Ecuatorial", { ca: "Guinea Equatorial", eu: "Ekuatore Ginea", en: "Equatorial Guinea" })),
  country('grc', 2, 'continent-europe', 'grc', n("Grecia", { ca: "Grècia", eu: "Grezia", en: "Greece" })),
  country('gtm', 3, 'continent-north-america', 'gtm', n("Guatemala")),
  country('guy', 3, 'continent-south-america', 'guy', n("Guyana")),
  country('hnd', 3, 'continent-north-america', 'hnd', n("Honduras", { ca: "Hondures" })),
  country('hrv', 3, 'continent-europe', 'hrv', n("Croacia", { ca: "Croàcia", eu: "Kroazia", en: "Croatia" })),
  country('hti', 3, 'continent-north-america', 'hti', n("Haití", { eu: "Haiti", en: "Haiti" })),
  country('hun', 3, 'continent-europe', 'hun', n("Hungría", { ca: "Hongria", eu: "Hungaria", en: "Hungary" })),
  country('idn', 3, 'continent-asia', 'idn', n("Indonesia", { ca: "Indonèsia" })),
  country('ind', 2, 'continent-asia', 'ind', n("India", { ca: "Índia" })),
  country('irl', 2, 'continent-europe', 'irl', n("Irlanda", { en: "Ireland" })),
  country('irn', 3, 'continent-asia', 'irn', n("Irán", { ca: "Iran", eu: "Iran", en: "Iran" })),
  country('irq', 3, 'continent-asia', 'irq', n("Irak", { ca: "Iraq", en: "Iraq" })),
  country('isl', 3, 'continent-europe', 'isl', n("Islandia", { ca: "Islàndia", en: "Iceland" })),
  country('isr', 3, 'continent-asia', 'isr', n("Israel")),
  country('ita', 2, 'continent-europe', 'ita', n("Italia", { ca: "Itàlia", en: "Italy" })),
  country('jam', 3, 'continent-north-america', 'jam', n("Jamaica", { eu: "Jamaika" })),
  country('jor', 3, 'continent-asia', 'jor', n("Jordania", { ca: "Jordània", en: "Jordan" })),
  country('jpn', 2, 'continent-asia', 'jpn', n("Japón", { ca: "Japó", eu: "Japonia", en: "Japan" })),
  country('kaz', 3, 'continent-asia', 'kaz', n("Kazajistán", { ca: "Kazakhstan", eu: "Kazakhstan", en: "Kazakhstan" })),
  country('ken', 3, 'continent-africa', 'ken', n("Kenia", { ca: "Kenya", eu: "Kenya", en: "Kenya" })),
  country('kgz', 3, 'continent-asia', 'kgz', n("Kirguistán", { ca: "Kirguizstan", eu: "Kirgizistan", en: "Kyrgyzstan" })),
  country('khm', 3, 'continent-asia', 'khm', n("Camboya", { ca: "Cambodja", eu: "Kanbodia", en: "Cambodia" })),
  country('kor', 3, 'continent-asia', 'kor', n("Corea del Sur", { ca: "Corea del Sud", eu: "Hego Korea", en: "South Korea" })),
  country('kos', 3, 'continent-europe', 'kos', n("Kosovo")),
  country('kwt', 3, 'continent-asia', 'kwt', n("Kuwait")),
  country('lao', 3, 'continent-asia', 'lao', n("Laos", { ca: "Lao" })),
  country('lbn', 3, 'continent-asia', 'lbn', n("Líbano", { ca: "Líban", eu: "Libano", en: "Lebanon" })),
  country('lbr', 3, 'continent-africa', 'lbr', n("Liberia", { ca: "Libèria" })),
  country('lby', 3, 'continent-africa', 'lby', n("Libia", { ca: "Líbia", en: "Libya" })),
  country('lka', 3, 'continent-asia', 'lka', n("Sri Lanka")),
  country('lso', 3, 'continent-africa', 'lso', n("Lesoto", { ca: "Lesotho", eu: "Lesotho", en: "Lesotho" })),
  country('ltu', 3, 'continent-europe', 'ltu', n("Lituania", { ca: "Lituània", en: "Lithuania" })),
  country('lux', 3, 'continent-europe', 'lux', n("Luxemburgo", { ca: "Luxemburg", eu: "Luxenburgo", en: "Luxembourg" })),
  country('lva', 3, 'continent-europe', 'lva', n("Letonia", { ca: "Letònia", en: "Latvia" })),
  country('mar', 2, 'continent-africa', 'mar', n("Marruecos", { ca: "Marroc", eu: "Maroko", en: "Morocco" })),
  country('mda', 3, 'continent-europe', 'mda', n("Moldavia", { ca: "Moldàvia", en: "Moldova" })),
  country('mdg', 3, 'continent-africa', 'mdg', n("Madagascar", { eu: "Madagaskar" })),
  country('mex', 2, 'continent-north-america', 'mex', n("México", { ca: "Mèxic", eu: "Mexiko", en: "Mexico" })),
  country('mkd', 3, 'continent-europe', 'mkd', n("Macedonia del Norte", { ca: "Macedònia del Nord", eu: "Ipar Mazedonia", en: "North Macedonia" })),
  country('mli', 3, 'continent-africa', 'mli', n("Mali")),
  country('mmr', 3, 'continent-asia', 'mmr', n("Myanmar (Birmania)", { ca: "Myanmar (Birmània)", en: "Myanmar (Burma)" })),
  country('mne', 3, 'continent-europe', 'mne', n("Montenegro")),
  country('mng', 3, 'continent-asia', 'mng', n("Mongolia", { ca: "Mongòlia" })),
  country('moz', 3, 'continent-africa', 'moz', n("Mozambique", { ca: "Moçambic", eu: "Mozambike" })),
  country('mrt', 3, 'continent-africa', 'mrt', n("Mauritania", { ca: "Mauritània" })),
  country('mwi', 3, 'continent-africa', 'mwi', n("Malaui", { ca: "Malawi", eu: "Malawi", en: "Malawi" })),
  country('mys', 3, 'continent-asia', 'mys', n("Malasia", { ca: "Malàisia", eu: "Malaysia", en: "Malaysia" })),
  country('nam', 3, 'continent-africa', 'nam', n("Namibia", { ca: "Namíbia" })),
  country('ner', 3, 'continent-africa', 'ner', n("Níger", { eu: "Niger", en: "Niger" })),
  country('nga', 2, 'continent-africa', 'nga', n("Nigeria", { ca: "Nigèria" })),
  country('nic', 3, 'continent-north-america', 'nic', n("Nicaragua", { eu: "Nikaragua" })),
  country('nld', 2, 'continent-europe', 'nld', n("Países Bajos", { ca: "Països Baixos", eu: "Herbehereak", en: "Netherlands" })),
  country('nor', 2, 'continent-europe', 'nor', n("Noruega", { eu: "Norvegia", en: "Norway" })),
  country('npl', 3, 'continent-asia', 'npl', n("Nepal")),
  country('nzl', 2, 'continent-oceania', 'nzl', n("Nueva Zelanda", { ca: "Nova Zelanda", eu: "Zeelanda Berria", en: "New Zealand" })),
  country('omn', 3, 'continent-asia', 'omn', n("Omán", { ca: "Oman", eu: "Oman", en: "Oman" })),
  country('pak', 3, 'continent-asia', 'pak', n("Pakistán", { ca: "Pakistan", eu: "Pakistan", en: "Pakistan" })),
  country('pan', 3, 'continent-north-america', 'pan', n("Panamá", { ca: "Panamà", eu: "Panama", en: "Panama" })),
  country('per', 2, 'continent-south-america', 'per', n("Perú", { eu: "Peru", en: "Peru" })),
  country('phl', 3, 'continent-asia', 'phl', n("Filipinas", { ca: "Filipines", eu: "Filipinak", en: "Philippines" })),
  country('png', 3, 'continent-oceania', 'png', n("Papúa Nueva Guinea", { ca: "Papua Nova Guinea", eu: "Papua Ginea Berria", en: "Papua New Guinea" })),
  country('pol', 2, 'continent-europe', 'pol', n("Polonia", { ca: "Polònia", en: "Poland" })),
  country('prk', 3, 'continent-asia', 'prk', n("Corea del Norte", { ca: "Corea del Nord", eu: "Ipar Korea", en: "North Korea" })),
  country('prt', 2, 'continent-europe', 'prt', n("Portugal")),
  country('pry', 2, 'continent-south-america', 'pry', n("Paraguay", { ca: "Paraguai", eu: "Paraguai" })),
  country('pse', 3, 'continent-asia', 'pse', n("Territorios Palestinos", { ca: "Palestina", eu: "Palestinar Lurralde Okupatuak", en: "Palestine", es: "Palestina" })),
  country('qat', 3, 'continent-asia', 'qat', n("Catar", { ca: "Qatar", eu: "Qatar", en: "Qatar" })),
  country('rou', 3, 'continent-europe', 'rou', n("Rumanía", { ca: "Romania", eu: "Errumania", en: "Romania" })),
  country('rus', 2, 'continent-europe', groups.rus, n("Rusia", { ca: "Rússia", eu: "Errusia", en: "Russia" })),
  country('rwa', 3, 'continent-africa', 'rwa', n("Ruanda", { en: "Rwanda" })),
  country('sau', 3, 'continent-asia', 'sau', n("Arabia Saudí", { ca: "Aràbia Saudí", eu: "Saudi Arabia", en: "Saudi Arabia" })),
  country('sdn', 3, 'continent-africa', 'sdn', n("Sudán", { ca: "Sudan", eu: "Sudan", en: "Sudan" })),
  country('sen', 3, 'continent-africa', 'sen', n("Senegal")),
  country('slb', 3, 'continent-oceania', 'slb', n("Islas Salomón", { ca: "Illes Salomó", eu: "Salomon Uharteak", en: "Solomon Islands" })),
  country('sle', 3, 'continent-africa', 'sle', n("Sierra Leona", { ca: "Sierra Leone", en: "Sierra Leone" })),
  country('slv', 3, 'continent-north-america', 'slv', n("El Salvador")),
  country('som', 3, 'continent-africa', 'som', n("Somalia", { ca: "Somàlia" })),
  country('srb', 3, 'continent-europe', 'srb', n("Serbia", { ca: "Sèrbia" })),
  country('ssd', 3, 'continent-africa', 'ssd', n("Sudán del Sur", { ca: "Sudan del Sud", eu: "Hego Sudan", en: "South Sudan" })),
  country('sur', 3, 'continent-south-america', 'sur', n("Surinam", { en: "Suriname" })),
  country('svk', 3, 'continent-europe', 'svk', n("Eslovaquia", { ca: "Eslovàquia", eu: "Eslovakia", en: "Slovakia" })),
  country('svn', 3, 'continent-europe', 'svn', n("Eslovenia", { ca: "Eslovènia", en: "Slovenia" })),
  country('swe', 2, 'continent-europe', 'swe', n("Suecia", { ca: "Suècia", eu: "Suedia", en: "Sweden" })),
  country('swz', 3, 'continent-africa', 'swz', n("Esuatini", { ca: "Eswatini", eu: "Swazilandia", en: "Eswatini" })),
  country('syr', 3, 'continent-asia', 'syr', n("Siria", { ca: "Síria", en: "Syria" })),
  country('tcd', 3, 'continent-africa', 'tcd', n("Chad", { ca: "Txad", eu: "Txad" })),
  country('tgo', 3, 'continent-africa', 'tgo', n("Togo")),
  country('tha', 3, 'continent-asia', 'tha', n("Tailandia", { ca: "Tailàndia", eu: "Thailandia", en: "Thailand" })),
  country('tjk', 3, 'continent-asia', 'tjk', n("Tayikistán", { ca: "Tadjikistan", eu: "Tajikistan", en: "Tajikistan" })),
  country('tkm', 3, 'continent-asia', 'tkm', n("Turkmenistán", { ca: "Turkmenistan", eu: "Turkmenistan", en: "Turkmenistan" })),
  country('tls', 3, 'continent-asia', 'tls', n("Timor-Leste", { eu: "Ekialdeko Timor" })),
  country('tto', 3, 'continent-north-america', 'tto', n("Trinidad y Tobago", { ca: "Trinidad i Tobago", eu: "Trinidad eta Tobago", en: "Trinidad & Tobago" })),
  country('tun', 3, 'continent-africa', 'tun', n("Túnez", { ca: "Tunísia", eu: "Tunisia", en: "Tunisia" })),
  country('tur', 2, 'continent-asia', 'tur', n("Turquía", { ca: "Turquia", eu: "Turkia", en: "Türkiye" })),
  country('twn', 3, 'continent-asia', 'twn', n("Taiwán", { ca: "Taiwan", eu: "Taiwan", en: "Taiwan" })),
  country('tza', 3, 'continent-africa', 'tza', n("Tanzania", { ca: "Tanzània" })),
  country('uga', 3, 'continent-africa', 'uga', n("Uganda")),
  country('ukr', 2, 'continent-europe', 'ukr', n("Ucrania", { ca: "Ucraïna", eu: "Ukraina", en: "Ukraine" })),
  country('ury', 2, 'continent-south-america', 'ury', n("Uruguay", { ca: "Uruguai", eu: "Uruguai" })),
  country('usa', 2, 'continent-north-america', 'usa', n("Estados Unidos", { ca: "Estats Units", eu: "Ameriketako Estatu Batuak", en: "United States" })),
  country('uzb', 3, 'continent-asia', 'uzb', n("Uzbekistán", { ca: "Uzbekistan", eu: "Uzbekistan", en: "Uzbekistan" })),
  country('ven', 2, 'continent-south-america', 'ven', n("Venezuela", { ca: "Veneçuela" })),
  country('vnm', 3, 'continent-asia', 'vnm', n("Vietnam")),
  country('vut', 3, 'continent-oceania', 'vut', n("Vanuatu")),
  country('yem', 3, 'continent-asia', 'yem', n("Yemen", { ca: "Iemen" })),
  country('zaf', 2, 'continent-africa', 'zaf', n("Sudáfrica", { ca: "Sud-àfrica", eu: "Hegoafrika", en: "South Africa" })),
  country('zmb', 3, 'continent-africa', 'zmb', n("Zambia", { ca: "Zàmbia" })),
  country('zwe', 3, 'continent-africa', 'zwe', n("Zimbabue", { ca: "Zimbàbue", eu: "Zimbabwe", en: "Zimbabwe" })),

  // ── World · Tiers 4/5: capitals (one entity per country; countries whose
  //    capital shares the Spanish country name — Kuwait, Luxemburgo, Túnez,
  //    Yibuti — are omitted as trivial) ──
  capital('capital-afg', 5, 'country-afg', 'afg', n("Kabul")),
  capital('capital-ago', 5, 'country-ago', 'ago', n("Luanda")),
  capital('capital-alb', 5, 'country-alb', 'alb', n("Tirana")),
  capital('capital-are', 5, 'country-are', 'are', n("Abu Dabi", { en: "Abu Dhabi" })),
  capital('capital-arg', 4, 'country-arg', 'arg', n("Buenos Aires")),
  capital('capital-arm', 5, 'country-arm', 'arm', n("Ereván", { en: "Yerevan", ca: "Erevan" })),
  capital('capital-aus', 4, 'country-aus', 'aus', n("Canberra")),
  capital('capital-aut', 4, 'country-aut', 'aut', n("Viena", { en: "Vienna" })),
  capital('capital-aze', 5, 'country-aze', 'aze', n("Bakú", { en: "Baku" })),
  capital('capital-bdi', 5, 'country-bdi', 'bdi', n("Guitega", { ca: "Gitega", en: "Gitega" }), { capitals: ["Guitega", "Bujumbura"] }),
  capital('capital-bel', 4, 'country-bel', 'bel', n("Bruselas", { ca: "Brussel·les", en: "Brussels", eu: "Brusela" })),
  capital('capital-ben', 5, 'country-ben', 'ben', n("Porto-Novo")),
  capital('capital-bfa', 5, 'country-bfa', 'bfa', n("Uagadugú", { en: "Ouagadougou" })),
  capital('capital-bgd', 5, 'country-bgd', 'bgd', n("Daca", { en: "Dhaka" })),
  capital('capital-bgr', 5, 'country-bgr', 'bgr', n("Sofía", { en: "Sofia" })),
  capital('capital-bhs', 5, 'country-bhs', 'bhs', n("Nasáu")),
  capital('capital-bih', 5, 'country-bih', 'bih', n("Sarajevo")),
  capital('capital-blr', 5, 'country-blr', 'blr', n("Minsk")),
  capital('capital-blz', 5, 'country-blz', 'blz', n("Belmopán")),
  capital('capital-bol', 4, 'country-bol', 'bol', n("Sucre"), { capitals: ["Sucre", "La Paz"] }),
  capital('capital-bra', 4, 'country-bra', 'bra', n("Brasilia", { ca: "Brasília", eu: "Brasília", en: "Brasília" })),
  capital('capital-brn', 5, 'country-brn', 'brn', n("Bandar Seri Begawan")),
  capital('capital-btn', 5, 'country-btn', 'btn', n("Timbu", { en: "Thimphu" })),
  capital('capital-bwa', 5, 'country-bwa', 'bwa', n("Gaborone")),
  capital('capital-caf', 5, 'country-caf', 'caf', n("Bangui")),
  capital('capital-can', 4, 'country-can', 'can', n("Ottawa")),
  capital('capital-che', 4, 'country-che', 'che', n("Berna", { en: "Bern" })),
  capital('capital-chl', 4, 'country-chl', 'chl', n("Santiago")),
  capital('capital-chn', 4, 'country-chn', 'chn', n("Pekín", { en: "Beijing", ca: "Pequín", eu: "Pekin" })),
  capital('capital-civ', 5, 'country-civ', 'civ', n("Yamusukro", { en: "Yamoussoukro" })),
  capital('capital-cmr', 5, 'country-cmr', 'cmr', n("Yaundé", { en: "Yaoundé" })),
  capital('capital-cod', 5, 'country-cod', 'cod', n("Kinsasa", { en: "Kinshasa" })),
  capital('capital-cog', 5, 'country-cog', 'cog', n("Brazzaville")),
  capital('capital-col', 4, 'country-col', 'col', n("Bogotá")),
  capital('capital-cri', 5, 'country-cri', 'cri', n("San José")),
  capital('capital-cub', 4, 'country-cub', 'cub', n("La Habana", { en: "Havana" })),
  capital('capital-cyp', 5, 'country-cyp', 'cyp', n("Nicosia")),
  capital('capital-cze', 5, 'country-cze', 'cze', n("Praga", { en: "Prague" })),
  capital('capital-deu', 4, 'country-deu', 'deu', n("Berlín", { en: "Berlin" })),
  capital('capital-dnk', 4, 'country-dnk', 'dnk', n("Copenhague", { ca: "Copenhaguen", en: "Copenhagen", eu: "Kopenhage" })),
  capital('capital-dom', 5, 'country-dom', 'dom', n("Santo Domingo")),
  capital('capital-dza', 4, 'country-dza', 'dza', n("Argel", { ca: "Alger", en: "Algiers", eu: "Aljer" })),
  capital('capital-ecu', 4, 'country-ecu', 'ecu', n("Quito")),
  capital('capital-egy', 4, 'country-egy', 'egy', n("El Cairo", { ca: "el Caire", en: "Cairo", eu: "Kairo" })),
  capital('capital-eri', 5, 'country-eri', 'eri', n("Asmara")),
  capital('capital-esp', 4, 'country-esp', 'esp', n("Madrid")),
  capital('capital-est', 5, 'country-est', 'est', n("Tallin", { en: "Tallinn" })),
  capital('capital-eth', 5, 'country-eth', 'eth', n("Adís Abeba", { en: "Addis Ababa", ca: "Addis Abeba" })),
  capital('capital-fin', 4, 'country-fin', 'fin', n("Helsinki")),
  capital('capital-fji', 5, 'country-fji', 'fji', n("Suva")),
  capital('capital-fra', 4, 'country-fra', 'fra', n("París", { en: "Paris", eu: "Paris" })),
  capital('capital-gab', 5, 'country-gab', 'gab', n("Libreville")),
  capital('capital-gbr', 4, 'country-gbr', 'gbr', n("Londres", { en: "London" })),
  capital('capital-geo', 5, 'country-geo', 'geo', n("Tiflis", { en: "Tbilisi" })),
  capital('capital-gha', 5, 'country-gha', 'gha', n("Acra", { en: "Accra" })),
  capital('capital-gin', 5, 'country-gin', 'gin', n("Conakri")),
  capital('capital-gmb', 5, 'country-gmb', 'gmb', n("Banjul")),
  capital('capital-gnb', 5, 'country-gnb', 'gnb', n("Bisáu", { en: "Bissau" })),
  capital('capital-gnq', 5, 'country-gnq', 'gnq', n("Malabo")),
  capital('capital-grc', 4, 'country-grc', 'grc', n("Atenas", { ca: "Atenes", en: "Athens" })),
  capital('capital-gtm', 5, 'country-gtm', 'gtm', n("Ciudad de Guatemala", { en: "Guatemala City" })),
  capital('capital-guy', 5, 'country-guy', 'guy', n("Georgetown")),
  capital('capital-hnd', 5, 'country-hnd', 'hnd', n("Tegucigalpa")),
  capital('capital-hrv', 5, 'country-hrv', 'hrv', n("Zagreb")),
  capital('capital-hti', 5, 'country-hti', 'hti', n("Puerto Príncipe", { en: "Port-au-Prince" })),
  capital('capital-hun', 5, 'country-hun', 'hun', n("Budapest")),
  capital('capital-idn', 5, 'country-idn', 'idn', n("Yakarta", { en: "Jakarta" })),
  capital('capital-ind', 4, 'country-ind', 'ind', n("Nueva Delhi", { en: "New Delhi" })),
  capital('capital-irl', 4, 'country-irl', 'irl', n("Dublín", { en: "Dublin" })),
  capital('capital-irn', 5, 'country-irn', 'irn', n("Teherán", { en: "Tehran" })),
  capital('capital-irq', 5, 'country-irq', 'irq', n("Bagdad", { en: "Baghdad" })),
  capital('capital-isl', 5, 'country-isl', 'isl', n("Reikiavik", { en: "Reykjavík", ca: "Reykjavík" })),
  capital('capital-isr', 5, 'country-isr', 'isr', n("Jerusalén", { en: "Jerusalem", ca: "Jerusalem", eu: "Jerusalem" })),
  capital('capital-ita', 4, 'country-ita', 'ita', n("Roma", { en: "Rome" })),
  capital('capital-jam', 5, 'country-jam', 'jam', n("Kingston")),
  capital('capital-jor', 5, 'country-jor', 'jor', n("Amán")),
  capital('capital-jpn', 4, 'country-jpn', 'jpn', n("Tokio", { en: "Tokyo", ca: "Tòquio" })),
  capital('capital-kaz', 5, 'country-kaz', 'kaz', n("Astaná", { en: "Astana" })),
  capital('capital-ken', 5, 'country-ken', 'ken', n("Nairobi")),
  capital('capital-kgz', 5, 'country-kgz', 'kgz', n("Biskek", { en: "Bishkek" })),
  capital('capital-khm', 5, 'country-khm', 'khm', n("Nom Pen", { en: "Phnom Penh" })),
  capital('capital-kor', 5, 'country-kor', 'kor', n("Seúl", { en: "Seoul", ca: "Seül", eu: "Seul" })),
  capital('capital-kos', 5, 'country-kos', 'kos', n("Pristina")),
  capital('capital-lao', 5, 'country-lao', 'lao', n("Vientián", { en: "Vientiane" })),
  capital('capital-lbn', 5, 'country-lbn', 'lbn', n("Beirut")),
  capital('capital-lbr', 5, 'country-lbr', 'lbr', n("Monrovia")),
  capital('capital-lby', 5, 'country-lby', 'lby', n("Trípoli", { en: "Tripoli" })),
  capital('capital-lka', 5, 'country-lka', 'lka', n("Colombo"), { capitals: ["Colombo", "Sri Jayawardenapura Kotte"] }),
  capital('capital-lso', 5, 'country-lso', 'lso', n("Maseru")),
  capital('capital-ltu', 5, 'country-ltu', 'ltu', n("Vilna", { en: "Vilnius" })),
  capital('capital-lva', 5, 'country-lva', 'lva', n("Riga")),
  capital('capital-mar', 4, 'country-mar', 'mar', n("Rabat")),
  capital('capital-mda', 5, 'country-mda', 'mda', n("Chisináu", { en: "Chișinău" })),
  capital('capital-mdg', 5, 'country-mdg', 'mdg', n("Antananarivo")),
  capital('capital-mex', 4, 'country-mex', 'mex', n("Ciudad de México", { en: "Mexico City", ca: "Ciutat de Mèxic" })),
  capital('capital-mkd', 5, 'country-mkd', 'mkd', n("Skopie", { en: "Skopje" })),
  capital('capital-mli', 5, 'country-mli', 'mli', n("Bamako")),
  capital('capital-mmr', 5, 'country-mmr', 'mmr', n("Naipyidó", { en: "Naypyidaw" })),
  capital('capital-mne', 5, 'country-mne', 'mne', n("Podgorica")),
  capital('capital-mng', 5, 'country-mng', 'mng', n("Ulán Bator", { en: "Ulaanbaatar" })),
  capital('capital-moz', 5, 'country-moz', 'moz', n("Maputo")),
  capital('capital-mrt', 5, 'country-mrt', 'mrt', n("Nuakchot", { en: "Nouakchott" })),
  capital('capital-mwi', 5, 'country-mwi', 'mwi', n("Lilongüe", { en: "Lilongwe" })),
  capital('capital-mys', 5, 'country-mys', 'mys', n("Kuala Lumpur")),
  capital('capital-nam', 5, 'country-nam', 'nam', n("Windhoek")),
  capital('capital-ner', 5, 'country-ner', 'ner', n("Niamey")),
  capital('capital-nga', 4, 'country-nga', 'nga', n("Abuya", { en: "Abuja" })),
  capital('capital-nic', 5, 'country-nic', 'nic', n("Managua")),
  capital('capital-nld', 4, 'country-nld', 'nld', n("Ámsterdam", { en: "Amsterdam" })),
  capital('capital-nor', 4, 'country-nor', 'nor', n("Oslo")),
  capital('capital-npl', 5, 'country-npl', 'npl', n("Katmandú", { en: "Kathmandu" })),
  capital('capital-nzl', 4, 'country-nzl', 'nzl', n("Wellington")),
  capital('capital-omn', 5, 'country-omn', 'omn', n("Mascate", { en: "Muscat" })),
  capital('capital-pak', 5, 'country-pak', 'pak', n("Islamabad")),
  capital('capital-pan', 5, 'country-pan', 'pan', n("Ciudad de Panamá", { en: "Panama City" })),
  capital('capital-per', 4, 'country-per', 'per', n("Lima")),
  capital('capital-phl', 5, 'country-phl', 'phl', n("Manila")),
  capital('capital-png', 5, 'country-png', 'png', n("Port Moresby")),
  capital('capital-pol', 4, 'country-pol', 'pol', n("Varsovia", { en: "Warsaw", ca: "Varsòvia" })),
  capital('capital-prk', 5, 'country-prk', 'prk', n("Pionyang", { en: "Pyongyang" })),
  capital('capital-prt', 4, 'country-prt', 'prt', n("Lisboa", { en: "Lisbon" })),
  capital('capital-pry', 4, 'country-pry', 'pry', n("Asunción")),
  capital('capital-pse', 5, 'country-pse', 'pse', n("Ramala", { en: "Ramallah" })),
  capital('capital-qat', 5, 'country-qat', 'qat', n("Doha")),
  capital('capital-rou', 5, 'country-rou', 'rou', n("Bucarest", { en: "Bucharest" })),
  capital('capital-rus', 4, 'country-rus', groups.rus, n("Moscú", { en: "Moscow", ca: "Moscou", eu: "Mosku" })),
  capital('capital-rwa', 5, 'country-rwa', 'rwa', n("Kigali")),
  capital('capital-sau', 5, 'country-sau', 'sau', n("Riad", { en: "Riyadh" })),
  capital('capital-sdn', 5, 'country-sdn', 'sdn', n("Jartum", { en: "Khartoum" })),
  capital('capital-sen', 5, 'country-sen', 'sen', n("Dakar")),
  capital('capital-slb', 5, 'country-slb', 'slb', n("Honiara")),
  capital('capital-sle', 5, 'country-sle', 'sle', n("Freetown")),
  capital('capital-slv', 5, 'country-slv', 'slv', n("San Salvador")),
  capital('capital-som', 5, 'country-som', 'som', n("Mogadiscio", { en: "Mogadishu" })),
  capital('capital-srb', 5, 'country-srb', 'srb', n("Belgrado", { en: "Belgrade" })),
  capital('capital-ssd', 5, 'country-ssd', 'ssd', n("Yuba", { en: "Juba" })),
  capital('capital-sur', 5, 'country-sur', 'sur', n("Paramaribo")),
  capital('capital-svk', 5, 'country-svk', 'svk', n("Bratislava")),
  capital('capital-svn', 5, 'country-svn', 'svn', n("Liubliana", { en: "Ljubljana" })),
  capital('capital-swe', 4, 'country-swe', 'swe', n("Estocolmo", { en: "Stockholm", ca: "Estocolm" })),
  capital('capital-swz', 5, 'country-swz', 'swz', n("Mbabane")),
  capital('capital-syr', 5, 'country-syr', 'syr', n("Damasco", { en: "Damascus" })),
  capital('capital-tcd', 5, 'country-tcd', 'tcd', n("Yamena", { en: "N'Djamena" })),
  capital('capital-tgo', 5, 'country-tgo', 'tgo', n("Lomé")),
  capital('capital-tha', 5, 'country-tha', 'tha', n("Bangkok")),
  capital('capital-tjk', 5, 'country-tjk', 'tjk', n("Dusambé", { en: "Dushanbe" })),
  capital('capital-tkm', 5, 'country-tkm', 'tkm', n("Asjabad", { en: "Ashgabat" })),
  capital('capital-tls', 5, 'country-tls', 'tls', n("Dili")),
  capital('capital-tto', 5, 'country-tto', 'tto', n("Puerto España", { en: "Port of Spain" })),
  capital('capital-tur', 4, 'country-tur', 'tur', n("Ankara")),
  capital('capital-twn', 5, 'country-twn', 'twn', n("Taipéi", { en: "Taipei" })),
  capital('capital-tza', 5, 'country-tza', 'tza', n("Dodoma")),
  capital('capital-uga', 5, 'country-uga', 'uga', n("Kampala")),
  capital('capital-ukr', 4, 'country-ukr', 'ukr', n("Kiev", { en: "Kyiv", ca: "Kíiv", eu: "Kyiv" })),
  capital('capital-ury', 4, 'country-ury', 'ury', n("Montevideo")),
  capital('capital-usa', 4, 'country-usa', 'usa', n("Washington D. C.", { en: "Washington, D.C." })),
  capital('capital-uzb', 5, 'country-uzb', 'uzb', n("Taskent", { en: "Tashkent" })),
  capital('capital-ven', 4, 'country-ven', 'ven', n("Caracas")),
  capital('capital-vnm', 5, 'country-vnm', 'vnm', n("Hanói", { en: "Hanoi" })),
  capital('capital-vut', 5, 'country-vut', 'vut', n("Port Vila")),
  capital('capital-yem', 5, 'country-yem', 'yem', n("Saná", { en: "Sanaa" })),
  capital('capital-zaf', 4, 'country-zaf', 'zaf', n("Pretoria"), { capitals: ["Pretoria", "Ciudad del Cabo", "Bloemfontein"] }),
  capital('capital-zmb', 5, 'country-zmb', 'zmb', n("Lusaka")),
  capital('capital-zwe', 5, 'country-zwe', 'zwe', n("Harare")),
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
function provinceCapital(
  id: string, difficulty: 4 | 5, parentId: string, mapRegionId: string, names: LocaleNames
): GeoEntity {
  return { id, kind: 'province-capital', names, difficulty, parentId, mapRegionId, capitals: [names.es] };
}
function country(
  mapRegionId: string, difficulty: 2 | 3, parentId: string, region: string, names: LocaleNames
): GeoEntity {
  return { id: `country-${mapRegionId}`, kind: 'country', names, difficulty, parentId, mapRegionId: region };
}
function capital(
  id: string, difficulty: 4 | 5, parentId: string, region: string, names: LocaleNames, extra?: { capitals?: string[] }
): GeoEntity {
  // capitals always lists every accepted spelling — defaulting to the Spanish
  // display name keeps single-capital entities uniform.
  return {
    id, kind: 'capital', names, difficulty, parentId, mapRegionId: region,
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

const ENTITIES_BY_ID = new Map(GEO_ENTITIES.map((e) => [e.id, e]));

/** Look up a geo entity by id (pseudo-Word.id == GeoEntity.id). */
export function getGeoEntity(id: string): GeoEntity | undefined {
  return ENTITIES_BY_ID.get(id);
}

/** Localized name with the locale fallback already applied by `n()`. */
export function geoName(entity: GeoEntity, language: Language): string {
  return entity.names[language] ?? entity.names.es;
}

export type { GeoEntity } from '$lib/types/geo-types';
