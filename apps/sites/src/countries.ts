/**
 * Every country and territory (ISO 3166): English name, two- and three-letter code, and
 * its time zones (IANA). Names are stored on the sites, so they must not depend on the
 * browser. Sources: Unicode CLDR names, ISO 3166 codes, IANA zone.tab.
 */
export interface Country {
  name: string;
  iso2: string;
  iso3: string;
  zones: string[];
}

const DATA = `
Afghanistan|AF|AFG|Asia/Kabul
Åland Islands|AX|ALA|Europe/Mariehamn
Albania|AL|ALB|Europe/Tirane
Algeria|DZ|DZA|Africa/Algiers
American Samoa|AS|ASM|Pacific/Pago_Pago
Andorra|AD|AND|Europe/Andorra
Angola|AO|AGO|Africa/Luanda
Anguilla|AI|AIA|America/Anguilla
Antarctica|AQ|ATA|Antarctica/Casey Antarctica/Davis Antarctica/DumontDUrville Antarctica/Mawson Antarctica/McMurdo Antarctica/Rothera Antarctica/Syowa Antarctica/Troll Antarctica/Vostok
Antigua & Barbuda|AG|ATG|America/Antigua
Argentina|AR|ARG|America/Argentina/Buenos_Aires America/Argentina/Catamarca America/Argentina/Cordoba America/Argentina/Jujuy America/Argentina/La_Rioja America/Argentina/Mendoza America/Argentina/Rio_Gallegos America/Argentina/Salta America/Argentina/San_Juan America/Argentina/San_Luis America/Argentina/Tucuman America/Argentina/Ushuaia
Armenia|AM|ARM|Asia/Yerevan
Aruba|AW|ABW|America/Aruba
Australia|AU|AUS|Antarctica/Macquarie Australia/Adelaide Australia/Brisbane Australia/Broken_Hill Australia/Darwin Australia/Eucla Australia/Hobart Australia/Lord_Howe Australia/Melbourne Australia/Perth Australia/Sydney
Austria|AT|AUT|Europe/Vienna
Azerbaijan|AZ|AZE|Asia/Baku
Bahamas|BS|BHS|America/Nassau
Bahrain|BH|BHR|Asia/Bahrain
Bangladesh|BD|BGD|Asia/Dhaka
Barbados|BB|BRB|America/Barbados
Belarus|BY|BLR|Europe/Minsk
Belgium|BE|BEL|Europe/Brussels
Belize|BZ|BLZ|America/Belize
Benin|BJ|BEN|Africa/Porto-Novo
Bermuda|BM|BMU|Atlantic/Bermuda
Bhutan|BT|BTN|Asia/Thimphu
Bolivia|BO|BOL|America/La_Paz
Bosnia & Herzegovina|BA|BIH|Europe/Sarajevo
Botswana|BW|BWA|Africa/Gaborone
Bouvet Island|BV|BVT|
Brazil|BR|BRA|America/Araguaina America/Bahia America/Belem America/Boa_Vista America/Campo_Grande America/Cuiaba America/Eirunepe America/Fortaleza America/Maceio America/Manaus America/Noronha America/Porto_Velho America/Recife America/Rio_Branco America/Santarem America/Sao_Paulo
British Indian Ocean Territory|IO|IOT|Indian/Chagos
British Virgin Islands|VG|VGB|America/Tortola
Brunei|BN|BRN|Asia/Brunei
Bulgaria|BG|BGR|Europe/Sofia
Burkina Faso|BF|BFA|Africa/Ouagadougou
Burundi|BI|BDI|Africa/Bujumbura
Cambodia|KH|KHM|Asia/Phnom_Penh
Cameroon|CM|CMR|Africa/Douala
Canada|CA|CAN|America/Atikokan America/Blanc-Sablon America/Cambridge_Bay America/Creston America/Dawson America/Dawson_Creek America/Edmonton America/Fort_Nelson America/Glace_Bay America/Goose_Bay America/Halifax America/Inuvik America/Iqaluit America/Moncton America/Rankin_Inlet America/Regina America/St_Johns America/Swift_Current America/Toronto America/Vancouver America/Whitehorse America/Winnipeg
Cape Verde|CV|CPV|Atlantic/Cape_Verde
Caribbean Netherlands|BQ|BES|America/Kralendijk
Cayman Islands|KY|CYM|America/Cayman
Central African Republic|CF|CAF|Africa/Bangui
Chad|TD|TCD|Africa/Ndjamena
Chile|CL|CHL|America/Coyhaique America/Punta_Arenas America/Santiago Pacific/Easter
China|CN|CHN|Asia/Shanghai Asia/Urumqi
Christmas Island|CX|CXR|Indian/Christmas
Cocos (Keeling) Islands|CC|CCK|Indian/Cocos
Colombia|CO|COL|America/Bogota
Comoros|KM|COM|Indian/Comoro
Congo - Brazzaville|CG|COG|Africa/Brazzaville
Congo - Kinshasa|CD|COD|Africa/Kinshasa Africa/Lubumbashi
Cook Islands|CK|COK|Pacific/Rarotonga
Costa Rica|CR|CRI|America/Costa_Rica
Côte d’Ivoire|CI|CIV|Africa/Abidjan
Croatia|HR|HRV|Europe/Zagreb
Cuba|CU|CUB|America/Havana
Curaçao|CW|CUW|America/Curacao
Cyprus|CY|CYP|Asia/Famagusta Asia/Nicosia
Czechia|CZ|CZE|Europe/Prague
Denmark|DK|DNK|Europe/Copenhagen
Djibouti|DJ|DJI|Africa/Djibouti
Dominica|DM|DMA|America/Dominica
Dominican Republic|DO|DOM|America/Santo_Domingo
Ecuador|EC|ECU|America/Guayaquil Pacific/Galapagos
Egypt|EG|EGY|Africa/Cairo
El Salvador|SV|SLV|America/El_Salvador
Equatorial Guinea|GQ|GNQ|Africa/Malabo
Eritrea|ER|ERI|Africa/Asmara
Estonia|EE|EST|Europe/Tallinn
Eswatini|SZ|SWZ|Africa/Mbabane
Ethiopia|ET|ETH|Africa/Addis_Ababa
Falkland Islands|FK|FLK|Atlantic/Stanley
Faroe Islands|FO|FRO|Atlantic/Faroe
Fiji|FJ|FJI|Pacific/Fiji
Finland|FI|FIN|Europe/Helsinki
France|FR|FRA|Europe/Paris
French Guiana|GF|GUF|America/Cayenne
French Polynesia|PF|PYF|Pacific/Gambier Pacific/Marquesas Pacific/Tahiti
French Southern Territories|TF|ATF|Indian/Kerguelen
Gabon|GA|GAB|Africa/Libreville
Gambia|GM|GMB|Africa/Banjul
Georgia|GE|GEO|Asia/Tbilisi
Germany|DE|DEU|Europe/Berlin Europe/Busingen
Ghana|GH|GHA|Africa/Accra
Gibraltar|GI|GIB|Europe/Gibraltar
Greece|GR|GRC|Europe/Athens
Greenland|GL|GRL|America/Danmarkshavn America/Nuuk America/Scoresbysund America/Thule
Grenada|GD|GRD|
Guadeloupe|GP|GLP|America/Guadeloupe
Guam|GU|GUM|Pacific/Guam
Guatemala|GT|GTM|America/Guatemala
Guernsey|GG|GGY|Europe/Guernsey
Guinea|GN|GIN|Africa/Conakry
Guinea-Bissau|GW|GNB|Africa/Bissau
Guyana|GY|GUY|America/Guyana
Haiti|HT|HTI|America/Port-au-Prince
Heard & McDonald Islands|HM|HMD|
Honduras|HN|HND|America/Tegucigalpa
Hong Kong SAR China|HK|HKG|Asia/Hong_Kong
Hungary|HU|HUN|Europe/Budapest
Iceland|IS|ISL|Atlantic/Reykjavik
India|IN|IND|Asia/Kolkata
Indonesia|ID|IDN|Asia/Jakarta Asia/Jayapura Asia/Makassar Asia/Pontianak
Iran|IR|IRN|Asia/Tehran
Iraq|IQ|IRQ|Asia/Baghdad
Ireland|IE|IRL|Europe/Dublin
Isle of Man|IM|IMN|Europe/Isle_of_Man
Israel|IL|ISR|Asia/Jerusalem
Italy|IT|ITA|Europe/Rome
Jamaica|JM|JAM|America/Jamaica
Japan|JP|JPN|Asia/Tokyo
Jersey|JE|JEY|Europe/Jersey
Jordan|JO|JOR|Asia/Amman
Kazakhstan|KZ|KAZ|Asia/Almaty Asia/Aqtau Asia/Aqtobe Asia/Atyrau Asia/Oral Asia/Qostanay Asia/Qyzylorda
Kenya|KE|KEN|Africa/Nairobi
Kiribati|KI|KIR|Pacific/Kanton Pacific/Kiritimati Pacific/Tarawa
Kosovo|XK|XKK|
Kuwait|KW|KWT|Asia/Kuwait
Kyrgyzstan|KG|KGZ|Asia/Bishkek
Laos|LA|LAO|Asia/Vientiane
Latvia|LV|LVA|Europe/Riga
Lebanon|LB|LBN|Asia/Beirut
Lesotho|LS|LSO|Africa/Maseru
Liberia|LR|LBR|Africa/Monrovia
Libya|LY|LBY|Africa/Tripoli
Liechtenstein|LI|LIE|Europe/Vaduz
Lithuania|LT|LTU|Europe/Vilnius
Luxembourg|LU|LUX|Europe/Luxembourg
Macao SAR China|MO|MAC|Asia/Macau
Madagascar|MG|MDG|Indian/Antananarivo
Malawi|MW|MWI|Africa/Blantyre
Malaysia|MY|MYS|Asia/Kuala_Lumpur Asia/Kuching
Maldives|MV|MDV|Indian/Maldives
Mali|ML|MLI|Africa/Bamako
Malta|MT|MLT|Europe/Malta
Marshall Islands|MH|MHL|Pacific/Kwajalein Pacific/Majuro
Martinique|MQ|MTQ|America/Martinique
Mauritania|MR|MRT|Africa/Nouakchott
Mauritius|MU|MUS|Indian/Mauritius
Mayotte|YT|MYT|Indian/Mayotte
Mexico|MX|MEX|America/Bahia_Banderas America/Cancun America/Chihuahua America/Ciudad_Juarez America/Hermosillo America/Matamoros America/Mazatlan America/Merida America/Mexico_City America/Monterrey America/Ojinaga America/Tijuana
Micronesia|FM|FSM|Pacific/Chuuk Pacific/Kosrae Pacific/Pohnpei
Moldova|MD|MDA|Europe/Chisinau
Monaco|MC|MCO|Europe/Monaco
Mongolia|MN|MNG|Asia/Hovd Asia/Ulaanbaatar
Montenegro|ME|MNE|Europe/Podgorica
Montserrat|MS|MSR|America/Montserrat
Morocco|MA|MAR|Africa/Casablanca
Mozambique|MZ|MOZ|Africa/Maputo
Myanmar (Burma)|MM|MMR|Asia/Yangon
Namibia|NA|NAM|Africa/Windhoek
Nauru|NR|NRU|Pacific/Nauru
Nepal|NP|NPL|Asia/Kathmandu
Netherlands|NL|NLD|Europe/Amsterdam
New Caledonia|NC|NCL|Pacific/Noumea
New Zealand|NZ|NZL|Pacific/Auckland Pacific/Chatham
Nicaragua|NI|NIC|America/Managua
Niger|NE|NER|Africa/Niamey
Nigeria|NG|NGA|Africa/Lagos
Niue|NU|NIU|Pacific/Niue
Norfolk Island|NF|NFK|Pacific/Norfolk
North Korea|KP|PRK|Asia/Pyongyang
North Macedonia|MK|MKD|Europe/Skopje
Northern Mariana Islands|MP|MNP|Pacific/Saipan
Norway|NO|NOR|Europe/Oslo
Oman|OM|OMN|Asia/Muscat
Pakistan|PK|PAK|Asia/Karachi
Palau|PW|PLW|Pacific/Palau
Palestinian Territories|PS|PSE|Asia/Gaza Asia/Hebron
Panama|PA|PAN|America/Panama
Papua New Guinea|PG|PNG|Pacific/Bougainville Pacific/Port_Moresby
Paraguay|PY|PRY|America/Asuncion
Peru|PE|PER|America/Lima
Philippines|PH|PHL|Asia/Manila
Pitcairn Islands|PN|PCN|Pacific/Pitcairn
Poland|PL|POL|Europe/Warsaw
Portugal|PT|PRT|Atlantic/Azores Atlantic/Madeira Europe/Lisbon
Puerto Rico|PR|PRI|America/Puerto_Rico
Qatar|QA|QAT|Asia/Qatar
Réunion|RE|REU|Indian/Reunion
Romania|RO|ROU|Europe/Bucharest
Russia|RU|RUS|Asia/Anadyr Asia/Barnaul Asia/Chita Asia/Irkutsk Asia/Kamchatka Asia/Khandyga Asia/Krasnoyarsk Asia/Magadan Asia/Novokuznetsk Asia/Novosibirsk Asia/Omsk Asia/Sakhalin Asia/Srednekolymsk Asia/Tomsk Asia/Ust-Nera Asia/Vladivostok Asia/Yakutsk Asia/Yekaterinburg Europe/Astrakhan Europe/Kaliningrad Europe/Kirov Europe/Moscow Europe/Samara Europe/Saratov Europe/Ulyanovsk Europe/Volgograd
Rwanda|RW|RWA|Africa/Kigali
Samoa|WS|WSM|Pacific/Apia
San Marino|SM|SMR|Europe/San_Marino
São Tomé & Príncipe|ST|STP|Africa/Sao_Tome
Saudi Arabia|SA|SAU|Asia/Riyadh
Senegal|SN|SEN|Africa/Dakar
Serbia|RS|SRB|Europe/Belgrade
Seychelles|SC|SYC|Indian/Mahe
Sierra Leone|SL|SLE|Africa/Freetown
Singapore|SG|SGP|Asia/Singapore
Sint Maarten|SX|SXM|America/Lower_Princes
Slovakia|SK|SVK|Europe/Bratislava
Slovenia|SI|SVN|Europe/Ljubljana
Solomon Islands|SB|SLB|Pacific/Guadalcanal
Somalia|SO|SOM|Africa/Mogadishu
South Africa|ZA|ZAF|Africa/Johannesburg
South Georgia & South Sandwich Islands|GS|SGS|Atlantic/South_Georgia
South Korea|KR|KOR|Asia/Seoul
South Sudan|SS|SSD|Africa/Juba
Spain|ES|ESP|Africa/Ceuta Atlantic/Canary Europe/Madrid
Sri Lanka|LK|LKA|Asia/Colombo
St. Barthélemy|BL|BLM|America/St_Barthelemy
St. Helena|SH|SHN|Atlantic/St_Helena
St. Kitts & Nevis|KN|KNA|America/St_Kitts
St. Lucia|LC|LCA|America/St_Lucia
St. Martin|MF|MAF|America/Marigot
St. Pierre & Miquelon|PM|SPM|America/Miquelon
St. Vincent & Grenadines|VC|VCT|America/St_Vincent
Sudan|SD|SDN|Africa/Khartoum
Suriname|SR|SUR|America/Paramaribo
Svalbard & Jan Mayen|SJ|SJM|Arctic/Longyearbyen
Sweden|SE|SWE|Europe/Stockholm
Switzerland|CH|CHE|Europe/Zurich
Syria|SY|SYR|Asia/Damascus
Taiwan|TW|TWN|Asia/Taipei
Tajikistan|TJ|TJK|Asia/Dushanbe
Tanzania|TZ|TZA|Africa/Dar_es_Salaam
Thailand|TH|THA|Asia/Bangkok
Timor-Leste|TL|TLS|Asia/Dili
Togo|TG|TGO|Africa/Lome
Tokelau|TK|TKL|Pacific/Fakaofo
Tonga|TO|TON|Pacific/Tongatapu
Trinidad & Tobago|TT|TTO|America/Port_of_Spain
Tunisia|TN|TUN|Africa/Tunis
Türkiye|TR|TUR|Europe/Istanbul
Turkmenistan|TM|TKM|Asia/Ashgabat
Turks & Caicos Islands|TC|TCA|America/Grand_Turk
Tuvalu|TV|TUV|Pacific/Funafuti
U.S. Outlying Islands|UM|UMI|Pacific/Midway Pacific/Wake
U.S. Virgin Islands|VI|VIR|America/St_Thomas
Uganda|UG|UGA|Africa/Kampala
Ukraine|UA|UKR|Europe/Kyiv Europe/Simferopol
United Arab Emirates|AE|ARE|Asia/Dubai
United Kingdom|GB|GBR|Europe/London
United States|US|USA|America/Adak America/Anchorage America/Boise America/Chicago America/Denver America/Detroit America/Indiana/Indianapolis America/Indiana/Knox America/Indiana/Marengo America/Indiana/Petersburg America/Indiana/Tell_City America/Indiana/Vincennes America/Indiana/Winamac America/Juneau America/Kentucky/Louisville America/Kentucky/Monticello America/Los_Angeles America/Menominee America/New_York America/Nome America/North_Dakota/Beulah America/North_Dakota/New_Salem America/Phoenix America/Sitka America/Yakutat Pacific/Honolulu
Uruguay|UY|URY|America/Montevideo
Uzbekistan|UZ|UZB|Asia/Samarkand Asia/Tashkent
Vanuatu|VU|VUT|Pacific/Efate
Vatican City|VA|VAT|
Venezuela|VE|VEN|America/Caracas
Vietnam|VN|VNM|Asia/Ho_Chi_Minh
Wallis & Futuna|WF|WLF|Pacific/Wallis
Western Sahara|EH|ESH|Africa/El_Aaiun
Yemen|YE|YEM|Asia/Aden
Zambia|ZM|ZMB|Africa/Lusaka
Zimbabwe|ZW|ZWE|Africa/Harare
`;

export const COUNTRIES: Country[] = DATA.trim()
  .split('\n')
  .map((line) => {
    const [name, iso2, iso3, zones] = line.split('|') as [string, string, string, string];
    return { name, iso2, iso3, zones: zones ? zones.split(' ') : [] };
  });
