// Versiegeschiedenis, nieuwste bovenaan. De bovenste versie is het versienummer van de app.
// Bij elke update: nieuw blok bovenaan én hetzelfde nummer in VERSION in sw.js (zie CLAUDE.md).
export const CHANGELOG = [
  {
    version: '1.0.73', date: '26 december 2026', title: 'Eén zoekbalk voor alles',
    intro: 'Bij Instellingen vind je nu boeken, platen en je eigen kast vanuit één zoekbalk.',
    items: [
      'Je ziet eerst wat je al in huis hebt, met daaronder boeken en platen die online gevonden zijn.',
      'Onder de zoekbalk staan nog twee knoppen: barcode scannen en een foto van de voorkant.',
      'De camera zoekt vanaf hier naar boeken én platen tegelijk. Je hoeft vooraf niet meer te kiezen.',
    ],
  },
  {
    version: '1.0.72', date: '26 december 2026', title: 'De schrijver bij je boek',
    intro: 'Boeken werken nu net als platen: alles over de schrijver vind je op de pagina van het boek.',
    items: [
      'Bij een boek zie je nu Boek en Schrijver: je andere boeken, je wishlist, Jouw smaak en een tip voor je volgende boek.',
      'Boeken krijgen een korte beschrijving en schrijvers een foto, als die vrij beschikbaar zijn.',
      'Zoek op een schrijver en je komt meteen bij al je boeken van die naam.',
      'De tabjes Info, Notities en Uitgave zijn vervallen. Wat je had ingevuld blijft bewaard en gaat mee in je Excel-backup.',
    ],
  },
  {
    version: '1.0.71', date: '26 december 2026', title: 'Een rustigere platenpagina',
    intro: 'Bij een plaat zie je nu alleen nog Nummers en Artiest.',
    items: [
      'De tabjes Info, Notities en Persing zijn vervallen.',
      'Wat je daar had ingevuld blijft bewaard en gaat mee in je Excel-backup.',
      'Je aankoop en de persing pas je nog aan via het potlood.',
    ],
  },
  {
    version: '1.0.70', date: '26 december 2026', title: 'De artiest bij je plaat',
    intro: 'Alles over een artiest vind je nu op de pagina van de plaat zelf.',
    items: [
      'Onder de nummers staat een korte samenvatting: hoeveel platen je hebt, je smaak in één zin en je andere platen.',
      'Het nieuwe tabje Artiest laat alles zien: je platen, je smaak, de kooptip en je wishlist. Tik op een plaat en je bent er meteen.',
      'Tik bij het zoeken op een artiest en je komt direct bij dit tabje uit.',
      'Het tabblad Artiesten is vervallen, zodat je sneller door je kast veegt.',
    ],
  },
  {
    version: '1.0.69', date: '26 december 2026', title: 'Boekje en plaatje op je wishlist',
    intro: 'De plusjes op je wishlist zien er nu uit als de knoppen die je al kent.',
    items: [
      'Bij Boeken wishlist staat het boekje van het tabblad Boeken, bij Albums wishlist de plaat van het tabblad Albums.',
      'Ze zijn ook iets kleiner, zodat je lijsten de aandacht krijgen.',
    ],
  },
  {
    version: '1.0.68', date: '26 december 2026', title: 'Een plus bij elke wishlist',
    intro: 'Toevoegen doe je nu precies bij de lijst waar het om gaat.',
    items: [
      'Naast Boeken wishlist en Albums wishlist staat een plusje. Daarmee zoek of scan je meteen een boek of een plaat.',
      'De grote plusknop onderaan is hier weg, zodat je je lijsten helemaal ziet.',
    ],
  },
  {
    version: '1.0.67', date: '26 december 2026', title: 'Boeken op je wishlist',
    intro: 'Je wishlist heeft nu twee lijsten: één voor boeken en één voor albums.',
    items: [
      'Zoek of scan je een boek, dan kies je zelf: in je collectie of op je wishlist.',
      'Boek gekocht? Eén tik en het staat in je kast. Toch niet? Dan zet je het net zo makkelijk terug.',
      'De boeken op je wishlist vind je ook terug bij het zoeken en in je Excel-backup.',
    ],
  },
  {
    version: '1.0.66', date: '26 december 2026', title: 'Boeken voorop',
    intro: 'De app opent nu bij je boeken.',
    items: [
      'De nieuwe volgorde is Boeken, Albums, Artiesten, Wishlist en Instellingen.',
      'In de opening schuiven de boeken naar hun plek in je kast en veranderen ze onderweg in je eigen omslagen.',
      'Tussen Boeken en Albums wisselen de boekknop en de plaatknop elkaar af terwijl je veegt.',
    ],
  },
  {
    version: '1.0.65', date: '25 december 2026', title: 'Grotere plaathelften',
    intro: 'De twee helften van de plaatknop zijn uitgeklapt weer wat groter.',
    items: [
      'Het glas eromheen is even breed gebleven als bij de boekknop.',
    ],
  },
  {
    version: '1.0.64', date: '25 december 2026', title: 'Uitleg bij Boeken',
    intro: 'Het tabblad Boeken laat je één keer zien hoe je een boek toevoegt.',
    items: [
      'Een pijltje wijst naar de boekknop. Open je hem, dan zie je hoe je zoekt, de omslag fotografeert of de barcode scant.',
      'Je ziet de uitleg ook als er al boeken in je kast staan.',
      'Kies een optie en de uitleg is klaar. Met boeken in je kast kun je hem ook wegtikken met het kruisje.',
    ],
  },
  {
    version: '1.0.63', date: '25 december 2026', title: 'Twee gelijke knoppen',
    intro: 'De plaatknop en de boekknop zijn uitgeklapt nu precies even breed.',
    items: [
      'De plaatknop is uitgeklapt compacter: de twee helften staan dichter bij het kruisje.',
      'Het glas eromheen is nu net zo breed als bij de boekknop.',
    ],
  },
  {
    version: '1.0.62', date: '25 december 2026', title: 'Mooi in het midden',
    intro: 'De omslag op de boekpagina staat weer waar hij hoort.',
    items: [
      'De omslag staat in het midden, zonder het lichte vlak ernaast.',
      'Boven een geopende plaat of een geopend boek is de overgang naar de witte balk rustiger.',
    ],
  },
  {
    version: '1.0.61', date: '25 december 2026', title: 'Bredere bladzijden',
    intro: 'De boekknop is makkelijker te bedienen.',
    items: [
      'De bladzijden van het open boek zijn breder. Zoeken en de camera raak je zo beter.',
      'De twee icoontjes zijn iets groter.',
    ],
  },
  {
    version: '1.0.60', date: '25 december 2026', title: 'Nu ook je boeken',
    intro: 'Er is een nieuw tabblad Boeken, met dezelfde kast voor je boeken als voor je platen.',
    items: [
      'Je boeken staan met hun echte omslag in drie kolommen. Tik er een aan voor je rating, notities en de uitgave.',
      'Zoek op titel, schrijver of ISBN, of scan de barcode. Een kleine tikfout is meestal geen probleem.',
      'De plusknop is hier een boek dat openslaat, met bladen die meebuigen.',
      'Kantel je iPhone op het tabblad Boeken en je bladert door je omslagen in Cover Flow. Je boeken gaan ook mee in de backup.',
    ],
  },
  {
    version: '1.0.59', date: '25 december 2026', title: 'Van rand tot rand',
    intro: 'De balk met de klok gaat nu ongemerkt over in de app.',
    items: [
      'Bovenaan elk scherm loopt de achtergrond zacht over in het wit van de balk. De harde rand is weg.',
      'Dat zie je overal: in de opening, op elk tabblad, bij het zoeken, in de camera en achter een geopend album.',
    ],
  },
  {
    version: '1.0.58', date: '24 december 2026', title: 'Links zoeken, rechts scannen',
    intro: 'De uitleg bij de plusknop staat nu precies boven de knop waar hij over gaat.',
    items: [
      'Links zie je hoe je een plaat opzoekt in de lijst.',
      'Rechts staan de twee dingen die je met de camera doet: de hoes fotograferen of de barcode scannen.',
      'De tekst bij een lege collectie is korter.',
    ],
  },
  {
    version: '1.0.57', date: '24 december 2026', title: 'Zo begin je',
    intro: 'Een lege collectie wijst je nu zelf de weg.',
    items: [
      'Een pijltje laat zien waar je je eerste plaat toevoegt.',
      'Open je de plusknop, dan zie je in twee tekeningen hoe je de hoes fotografeert of de barcode scant. Tik op een tekening en de camera staat meteen goed.',
      'Heb je een keuze gemaakt, dan verdwijnt de uitleg en komt hij niet meer terug.',
      'Het plaatje op lege schermen is weer mooi rond.',
    ],
  },
  {
    version: '1.0.56', date: '24 december 2026', title: 'Even rustig kijken',
    intro: 'De opening speelt nu altijd helemaal af.',
    items: [
      'Een tik op het scherm slaat de opening niet meer over. Zo mis je hem nooit per ongeluk.',
    ],
  },
  {
    version: '1.0.55', date: '24 december 2026', title: 'Op één lijn',
    intro: 'De opening is nog wat strakker.',
    items: [
      'De kast en de tafel zijn nu precies even breed als de rijen met boeken en platen die erna komen.',
    ],
  },
  {
    version: '1.0.54', date: '24 december 2026', title: 'Alles in één kast',
    intro: 'ShelfCare opent met een nieuw verhaal, over je hele kast.',
    items: [
      'Boeken en platen belanden eerst kriskras in de kast en op tafel, en schuiven dan netjes op rij.',
      'Links staan bekende klassiekers, van Max Havelaar tot Moby Dick. De platen rechts knipogen naar bekende artiesten: zie jij Lady Gouda?',
      'Aan het eind veranderen de platen onderweg in de albums uit je eigen collectie.',
      'Geen zin om te wachten? Tik op het scherm en je bent meteen binnen.',
    ],
  },
  {
    version: '1.0.53', date: '24 december 2026', title: 'Even ingedrukt houden',
    intro: 'Een plaat uit je collectie halen gaat nu net zo makkelijk als van je wishlist.',
    items: [
      'Houd een album ingedrukt en kies “Verwijder uit collectie”. Dat kan bij Albums, in Cover Flow en op de pagina van een artiest.',
      'Toch niet? Tik op “Ongedaan maken” en je plaat staat terug, met hoes, notities en rating.',
    ],
  },
  {
    version: '1.0.52', date: '23 december 2026', title: 'Een vleugje glas',
    intro: 'De kop is nu van zacht gekleurd glas.',
    items: [
      'Scrol je, dan schemeren je platen heel subtiel door achter de naam.',
      'Het glas heeft altijd de kleur van het tabblad en wordt dus nooit wit.',
    ],
  },
  {
    version: '1.0.51', date: '23 december 2026', title: 'Kleur uit één stuk',
    intro: 'De kop en je collectie delen nu dezelfde achtergrond.',
    items: [
      'De zachte kleur van elk tabblad loopt ongestoord door achter de naam, ook als je scrolt of veegt.',
      'Je platen verdwijnen netjes onder de kop, zonder witte balk, lijn of schaduw.',
    ],
  },
  {
    version: '1.0.50', date: '23 december 2026', title: 'Meer ruimte voor je platen',
    intro: 'De kop is lager en rustiger, met alle aandacht voor de naam.',
    items: [
      'De zoekknop rechtsboven is weg en de naam schuift omhoog. Je ziet meteen meer van je collectie.',
      'De onderkant van de kop is nu een strakke, rechte lijn.',
      'Zoeken in je eigen platen, artiesten en nummers doe je nu bovenaan Instellingen.',
    ],
  },
  {
    version: '1.0.49', date: '23 december 2026', title: 'Maak kennis met ShelfCare',
    intro: 'Een nieuwe naam bovenaan je collectie, groots en licht vormgegeven.',
    items: [
      'De naam is bijna drie keer zo groot en loopt sierlijk door over de rand van je scherm.',
      'Veeg je naar een ander tabblad, dan schuift hij rustig mee. Bij Instellingen zie je het einde.',
      'Ook als je scrolt blijft alles staan. Je platen schuiven er zacht vervaagd onderdoor.',
    ],
  },
  {
    version: '1.0.48', date: '23 december 2026', title: 'Rustiger openvouwen',
    intro: 'De plusknop beweegt nu zachter en vloeiender.',
    items: [
      'De plaat komt rustig in beweging, vouwt iets langzamer open en landt zacht. Sluiten gaat net zo.',
      'De icoontjes en het kruisje verschijnen geleidelijk mee.',
    ],
  },
  {
    version: '1.0.47', date: '23 december 2026', title: 'Rustiger wishlist',
    intro: 'De hoezen krijgen alle aandacht, en je ziet meteen wat je nog kunt afvinken.',
    items: [
      'Voor elke plaat staat nu een open rondje, iets kleiner dan de knop die er stond.',
      'Tik je erop, dan loopt het vol met goud en verschijnt het vinkje.',
    ],
  },
  {
    version: '1.0.46', date: '23 december 2026', title: 'Klaar om af te vinken',
    intro: 'Je wishlist laat duidelijker zien wat je nog niet hebt.',
    items: [
      'Het vinkje bij een plaat is nu grijs. Pas als je tikt, licht het op in goud.',
    ],
  },
  {
    version: '1.0.45', date: '23 december 2026', title: 'Recht naar je wishlist',
    intro: 'Voeg je een plaat toe vanaf Wishlist, dan zie je meteen waar hij terechtkomt.',
    items: [
      'Zoeken, scannen en zelf toevoegen laten nu duidelijk zien dat de plaat op je wishlist komt.',
      'Heb je hem al in de kast staan? Tik op ‘Heb ik al’ en hij gaat naar je collectie.',
    ],
  },
  {
    version: '1.0.44', date: '23 december 2026', title: 'Gekocht!',
    intro: 'Een plaat van je wishlist afvinken is nu een klein feestje.',
    items: [
      'Elke plaat op je wishlist heeft een knop met een vinkje. Eén tik en hij staat in je collectie; vegen hoeft niet meer.',
      'Een pop-up toont de hoes, met de plaat die er als een zon achter opkomt.',
      'Toch niet gekocht? Eén tik in de pop-up en hij staat weer op je wishlist.',
      'Wil je een plaat niet meer? Houd hem ingedrukt en haal hem van je lijst. Prioriteiten zijn weg: je nieuwste wens staat bovenaan.',
    ],
  },
  {
    version: '1.0.43', date: '23 december 2026', title: 'Lichter scrollen',
    intro: 'Een geopend album of een geopende artiest scrollt met veel minder werk voor je iPhone.',
    items: [
      'Wat achter de open pagina schuilgaat, rekent niet meer mee terwijl jij scrolt.',
      'De ronde knoppen bovenaan zijn lichter gemaakt en zien er vrijwel hetzelfde uit.',
      'Sluiten met een veeg omlaag werkt zoals je gewend bent.',
    ],
  },
  {
    version: '1.0.42', date: '23 december 2026', title: 'Plusknop bij je wishlist',
    intro: 'Een plaat waar je van droomt, zet je nu direct op je lijst.',
    items: [
      'De plusknop staat nu ook bij Wishlist. Zoek of scan je daar een plaat, dan is Wishlist de eerste keuze.',
      'Veeg je naar Artiesten of Instellingen, dan zakt de knop met je vinger mee uit beeld. Terug komt hij net zo weer omhoog.',
      'Opengeklapt liggen de halve platen ruimer en mooier in het midden van het glas.',
      'Kom je terug bij Albums, dan verschijnen de plaat en het glas samen.',
    ],
  },
  {
    version: '1.0.41', date: '23 december 2026', title: 'Gewoon verder bladeren',
    intro: 'De opengevouwen plusknop zit je niet meer in de weg.',
    items: [
      'Je scrolt door je platen en opent albums terwijl de knop open blijft staan.',
      'Klaar? Tik op het kruisje en de plaat rolt weer dicht.',
      'Veeg je tussen de tabbladen, dan schuiven de namen weer door tot de rand van je scherm.',
    ],
  },
  {
    version: '1.0.40', date: '23 december 2026', title: 'Sneller zien of je hem al hebt',
    intro: 'Handig in de platenzaak: je vindt je eigen platen beter en koopt niets dubbel.',
    items: [
      'Zoek in je collectie op artiest en titel samen. Leestekens en een tikfout maken niet meer uit.',
      'Kom je een plaat van je wishlist tegen bij het zoeken of scannen, dan tik je meteen op Gekocht.',
      'Heb je een plaat al, ook in een andere uitgave, dan zie je dat. Toch toevoegen kan altijd.',
      'Titels zijn korter: Deluxe Edition en Remaster staan bij een nieuwe plaat voortaan bij Persing. En lukt zoeken niet, dan hoor je dat sneller.',
    ],
  },
  {
    version: '1.0.39', date: '23 december 2026', title: 'Niets raakt meer kwijt',
    intro: 'Wat je verwijdert blijft weg, en wat je typt blijft staan.',
    items: [
      'Een verwijderde plaat komt niet meer vanzelf terug, en een notitie blijft bewaard, ook als je de app meteen sluit.',
      'Stop je halverwege het bewerken, dan vraagt de app eerst of je je wijzigingen wilt bewaren.',
      'Per ongeluk iets van je wishlist gehaald of op Gekocht gezet? Je maakt het met één tik ongedaan.',
      'Prijzen als 1.250,00 en € 25 komen goed over, en is je iPhone vol, dan zegt de app dat eerlijk.',
    ],
  },
  {
    version: '1.0.38', date: '23 december 2026', title: 'Mooier in balans',
    intro: 'De plusknop vouwt nu in één vloeiende beweging open.',
    items: [
      'De halve platen liggen dichter bij het kruisje, met rondom gelijke ruimte.',
      'De icoontjes draaien mee met de plaat en de groeven vervagen onderweg.',
    ],
  },
  {
    version: '1.0.37', date: '23 december 2026', title: 'Het verhaal bij je plaat',
    intro: 'Onder je rating lees je nu wat een plaat zo bijzonder maakt.',
    items: [
      'Een kort fragment van hooguit 50 woorden, waar het kan uit een recensie van een liefhebber. Anders komt het van Wikipedia.',
      'Je ziet eerst alleen het begin. Tik op Lees meer voor de rest, met bron en licentie erbij.',
      'Nieuwe platen krijgen hun beschrijving vanzelf. Is er geen goede tekst te vinden, dan blijft de plek leeg.',
      'Je leest de tekst in het Nederlands als die er is, en anders in het Engels.',
    ],
  },
  {
    version: '1.0.36', date: '23 december 2026', title: 'Jouw smaak, per artiest',
    intro: 'Open een artiest en ontdek wat je platen over jouw smaak vertellen.',
    items: [
      'De app vergelijkt de albums die je hebt met de albums die je niet hebt, en laat zien welke kant van de artiest je aanspreekt.',
      'Elke plaat is een rondje: gevuld als je hem hebt, open als je hem mist. Tik erop voor de titel.',
      'Een kooptip die bij je platen past, met uitleg. Eén tik en hij staat op je wishlist.',
      'Koop je een plaat of geef je sterren, dan verandert de analyse vanzelf mee.',
    ],
  },
  {
    version: '1.0.35', date: '23 december 2026', title: 'Een plusknop die openvouwt',
    intro: 'De plusknop is nu een plaat, en je instellingen hebben een eigen tabblad.',
    items: [
      'Tik op de plaat en hij splitst in twee halve platen: links zoek je een album, rechts scan je de hoes of barcode. Tik op het kruisje of ernaast en hij rolt weer dicht. De knop staat alleen bij Albums.',
      'Het laatste tabblad heet nu Instellingen. Zoeken en scannen staan er nog steeds bovenaan.',
      'Begin je met zoeken, dan zie je je vijf laatste zoekopdrachten. Met het kruisje wis je de tekst in één keer.',
      'Scrol je door je platen, dan blijft alleen het plaatje naast de tabbladen staan. Zo zie je meer van je collectie.',
    ],
  },
  {
    version: '1.0.34', date: '23 december 2026', title: 'Halve punten',
    intro: 'Soms is een plaat net iets meer dan een vier. Dat kun je nu precies aangeven.',
    items: [
      'Tik op de linkerhelft van een plaatje voor een half punt, op de rechterhelft voor een heel punt.',
      'Of schuif met je vinger over de plaatjes. Je rating staat er in cijfers onder.',
      'Tik nog eens op dezelfde plek om je rating te wissen.',
      'Halve punten gaan mee in je Excel-backup. Je kunt ze daar ook zelf invullen.',
    ],
  },
  {
    version: '1.0.33', date: '22 december 2026', title: 'Zoeken dat wél vindt',
    intro: 'Veel platen die eerst onvindbaar bleven, staan nu gewoon bovenaan.',
    items: [
      'Albums als Swimming en Some Girls komen nu wel tevoorschijn, en een kleine tikfout is geen probleem.',
      'Staat je plaat er niet duidelijk bij, dan zoekt de app vanzelf verder. Handig voor oudere verzamelaars.',
      'Tik op een zoekresultaat en je ziet alle albums van die artiest.',
      'Niets gevonden? Voeg de plaat zelf toe, met je eigen foto als hoes. En is een zoekdienst even druk, dan zegt de barcodescan dat eerlijk.',
    ],
  },
  {
    version: '1.0.32', date: '22 december 2026', title: 'Zelf platen toevoegen in Excel',
    intro: 'Typ een plaat in je backup en de app helpt je de juiste te vinden.',
    items: [
      'Herkent de app een plaat uit je bestand niet, dan krijg je na het terugzetten een aanbevolen keuze. Eén tik en hoes en nummers staan erbij.',
      'Staat een plaat er al in, dan voeg je ze samen. Losse nummers koppel je aan de goede plaat.',
      'Geen tijd? Kies Later en ga verder via ••• bij Nog te controleren.',
      'In Excel staan Toegevoegd op en Aantal nummers nu direct na het genre.',
    ],
  },
  {
    version: '1.0.31', date: '22 december 2026', title: 'Sneller van start',
    intro: 'De app opent nu rechtstreeks vanaf je iPhone, ook als je verbinding hapert.',
    items: [
      'De opening begint meteen, zonder eerst op internet te wachten.',
      'Foto’s en hoezen worden geladen in de maat waarin je ze ziet. Je originelen blijven bewaard.',
      'Een nieuwe versie onderbreekt je niet meer terwijl je bezig bent.',
      'De barcodescanner staat na het openen al voor je klaar.',
    ],
  },
  {
    version: '1.0.30', date: '22 december 2026', title: 'Je backup, nu gewoon in Excel',
    intro: 'Eén bestand dat je zelf kunt lezen en waarmee je alles in één keer terugzet, zonder je Discogs-token erin.',
    items: [
      'Je platen, wishlist, nummers, artiesten en hoezen staan elk overzichtelijk op een eigen tabblad. De losse Excel-lijst is daarom weg.',
      'Pas je iets aan in Excel, dan komt dat mee als je de backup terugzet.',
      'Op je Mac wordt het bestand gewoon gedownload. In de app op je iPhone kies je “Bewaar in Bestanden”.',
      'Vóór het terugzetten zie je of er iets in het bestand ontbreekt. Je oudere backups blijven werken.',
    ],
  },
  {
    version: '1.0.29', date: '22 december 2026', title: 'Je albums blijven op hun plek',
    intro: 'Kantel je iPhone en je bent nog precies waar je was.',
    items: [
      'Liggend zie je bij Albums steeds Cover Flow. Het raster schiet er niet meer even tussendoor.',
      'Liever het raster? Kies onder ••• bij Albums liggend welke weergave je wilt.',
      'In het raster blijven dezelfde platen in beeld als je kantelt, en verspringt er niets meer tijdens het scrollen.',
    ],
  },
  {
    version: '1.0.28', date: '22 december 2026', title: 'Altijd een frisse start',
    intro: 'Veeg naar een ander tabblad en je begint weer bovenaan.',
    items: [
      'Albums, Artiesten, Wishlist en Toevoegen openen altijd bovenaan, ook als je er eerder naar beneden had gescrold.',
      'Open en sluit je een album of artiest, dan blijf je gewoon op dezelfde plek.',
    ],
  },
  {
    version: '1.0.26', date: '22 december 2026', title: 'Thuis op elk scherm',
    intro: 'Vinyl van Hemel past zich nu aan je telefoon of tablet aan.',
    items: [
      'Op een tablet zie je meer platen en artiesten naast elkaar, met dezelfde marges als op je iPhone.',
      'Open je daar een album of artiest, dan staat de hoes of foto links en de rest ernaast.',
      'Ook je wishlist en Toevoegen benutten de hele breedte.',
    ],
  },
  {
    version: '1.0.25', date: '22 december 2026', title: 'Een lichtere druk',
    intro: 'Albums en artiesten geven snel en subtiel mee als je erop tikt.',
    items: [
      'De hoes zakt iets minder diep in en veert vlotter terug.',
      'Ook de tegels bij Artiesten zakken nu onder je vinger in, groot en klein even diep.',
    ],
  },
  {
    version: '1.0.24', date: '22 december 2026', title: 'Albums die meegeven',
    intro: 'Tik op een album en je voelt hem onder je vinger inzakken.',
    items: [
      'De hoes zakt even in en veert terug, terwijl het album van onder in beeld schuift.',
      'Scroll je door je collectie, dan blijven de hoezen rustig liggen.',
      'Staat Verminder beweging aan op je iPhone, dan wordt de hoes alleen iets donkerder.',
    ],
  },
  {
    version: '1.0.23', date: '22 december 2026', title: 'Je artiesten, speels in beeld',
    intro: 'Hoe meer platen je van een artiest hebt, hoe groter de tegel.',
    items: [
      'Artiesten staan nu in hetzelfde rooster als je albums, met kleine, middelgrote en grote vierkante tegels.',
      'Alles sluit precies op elkaar aan, zonder lege plekken. Soms krijgt een artiest daarvoor een iets ander formaat.',
      'Kantel je de iPhone, dan deelt het overzicht zich opnieuw in.',
    ],
  },
  {
    version: '1.0.22', date: '22 december 2026', title: 'De artiest in beeld',
    intro: 'Bij Artiesten zie je nu foto’s van de artiesten zelf.',
    items: [
      'De app zoekt vanzelf een foto bij je artiesten en bewaart die op je iPhone.',
      'Alleen foto’s die duidelijk vrij te gebruiken zijn, met de maker en de licentie op de artiestpagina.',
      'Geen vrije foto gevonden? Dan blijft de hoes staan, of je kiest zelf een foto met de cameraknop.',
    ],
  },
  {
    version: '1.0.20', date: '22 december 2026', title: 'Open zonder onderbreking',
    intro: 'De app herinnert je niet meer aan een backup.',
    items: [
      'De melding over een backup bij het openen is weg, net als de schakelaar ervoor in Instellingen.',
      'Een backup maak je nog steeds zelf wanneer je wilt, via ••• in de app.',
    ],
  },
  {
    version: '1.0.18', date: '22 december 2026', title: 'Een zachtere zonsopkomst',
    intro: 'De app opent meteen in één vloeiend kleurverloop.',
    items: [
      'De twee kleurvlakken die je bij het openen heel even zag, zijn weg.',
    ],
  },
  {
    version: '1.0.15', date: '22 december 2026', title: 'Meteen in de juiste kleur',
    intro: 'Open een album of artiest en de kleur is er al.',
    items: [
      'De app onthoudt de kleur van elke hoes en artiestfoto, ook van platen die je al had.',
      'Is een kleur nog niet bekend, dan vloeit hij zacht in beeld in plaats van te verspringen.',
    ],
  },
  {
    version: '1.0.14', date: '22 december 2026', title: 'Zoek je artiest, vind je plaat',
    intro: 'Typ een naam en de albums van die artiest staan bovenaan.',
    items: [
      'Zoek je op een artiest, dan zie je eerst de albums van die artiest. Andere albums die erop lijken staan eronder, en losse singles blijven weg.',
      'Zoeken via Apple Music werkt nu ook op de iPhone, met hoezen erbij.',
      'Platen zonder hoes krijgen er vanzelf een, als er een passende hoes te vinden is.',
      'Komt een plaat of hoes van Apple Music, dan open je hem daar met één tik vanaf de albumpagina.',
    ],
  },
  {
    version: '1.0.12', date: '22 december 2026', title: 'Altijd binnen handbereik',
    intro: 'Sluit een venster in één veeg, waar je ook bent gebleven.',
    items: [
      'Veeg omlaag vanaf het grijze balkje en het venster sluit, ook als je al verder naar beneden had gescrold.',
      'Dat werkt in elk venster met een grijs balkje, staand en liggend.',
    ],
  },
  {
    version: '1.0.11', date: '22 december 2026', title: 'Terug naar de artiest',
    intro: 'Sluit een plaat en je bent weer waar je was.',
    items: [
      'Open je een album vanaf een artiest, dan brengt omlaag vegen je eerst terug naar die artiest. Nog een keer vegen en je bent weer bij Artiesten.',
      'De artiestpagina blijft staan op de plek waar je was gebleven.',
      'Het werkt ook voor platen op je wishlist.',
    ],
  },
  {
    version: '1.0.10', date: '22 december 2026', title: 'Elke plaat zijn eigen kleur',
    intro: 'Open een album of artiest en het scherm kleurt mee.',
    items: [
      'Albums krijgen de meest opvallende kleur van de hoes, artiesten die van hun foto of een hoes. Tekst en knoppen passen zich aan, zodat alles goed leesbaar blijft.',
      'Logo, titel en kopjes krimpen in één vloeiende beweging mee met je vinger, en groeien net zo weer terug.',
      'Laat je halverwege los, dan schuift de kop vanzelf open of dicht.',
      'Voorbij het eerste en laatste paneel verschijnt geen andere achtergrondkleur meer.',
    ],
  },
  {
    version: '1.0.9', date: '22 december 2026', title: 'Zoeken achter glas',
    intro: 'Zoek zonder uit het oog te verliezen waar je was.',
    items: ['Het scherm waar je vandaan komt, schemert zacht door het zoekvenster heen, ook terwijl je typt.'],
  },
  {
    version: '1.0.8', date: '22 december 2026', title: 'Cover Flow luistert beter',
    intro: 'Blader, tik en open. Zo vaak achter elkaar als je wilt.',
    items: [
      'Een plaat die je opent, blijft open tot je hem zelf sluit.',
      'Tik op een plaat links of rechts en Cover Flow schuift er soepel naartoe.',
      'Na het sluiten van een plaat kun je meteen verder bladeren.',
    ],
  },
  {
    version: '1.0.7', date: '22 december 2026', title: 'Wat is er nieuw',
    intro: 'Volg hoe Vinyl van Hemel zich ontwikkelt.',
    items: ['Ontwikkelaarsinfo toont per versie wat er is veranderd. Je vindt het onder •••.'],
  },
  {
    version: '1.0.6', date: '22 december 2026', title: 'Ook liggend op zijn plek',
    intro: 'Kantel je iPhone en de hele app beweegt mee.',
    items: [
      'Alle schermen zijn ingedeeld voor de liggende stand, met één lage balk bovenaan.',
      'Cover Flow verschijnt alleen nog bij Albums en schuift niet meer over andere schermen.',
      'Links en rechts is de marge overal gelijk.',
    ],
  },
  {
    version: '1.0.5', date: '22 december 2026', title: 'Soepeler vegen, slimmer kijken',
    intro: 'Bladeren loopt vloeiender en de camera leest hoezen nauwkeuriger.',
    items: [
      'Titel en kopjes bewegen soepeler mee als je tussen de panelen veegt.',
      'Foto van hoes leest alleen wat binnen het kader staat, ook lichte tekst op een donkere hoes.',
      'Je ziet alleen platen die echt passen bij de gelezen tekst, en die tekst kun je zelf aanpassen.',
      'Hoes niet herkend? Dan scan je met één tik de barcode.',
    ],
  },
  {
    version: '1.0.4', date: '21 december 2026', title: 'Scherpere covers',
    intro: 'Je hoezen komen beter tot hun recht.',
    items: [
      'Covers worden in dubbele resolutie opgehaald en in hogere kwaliteit bewaard.',
      'Covers die je al had, worden vanzelf vervangen door een scherpere versie. Je eigen foto’s blijven zoals ze zijn.',
      'Rustigere panelen, met minder tekst onder de kopjes.',
    ],
  },
  {
    version: '1.0.3', date: '21 december 2026', title: 'Vanzelf up-to-date',
    intro: 'Nieuwe versies komen voortaan naar je toe.',
    items: [
      'De app zoekt bij het openen naar een update en laadt die automatisch.',
      'Lost op dat de app op een oude versie kon blijven staan.',
    ],
  },
  {
    version: '1.0.2', date: '21 december 2026', title: 'Betrouwbaarder verbinden',
    intro: 'Zoeken werkt ook als iOS ten onrechte meldt dat je offline bent.',
    items: [
      'Test verbinding laat per dienst zien of alles werkt.',
      'Lukt zoeken niet, dan zie je wat de reden is.',
    ],
  },
  {
    version: '1.0.1', date: '21 december 2026', title: 'Meer muziek om in te zoeken',
    intro: 'Reageert Apple niet, dan zoekt de app verder in MusicBrainz.',
    items: [
      'Albums, covers, nummers per kant en barcodes, zonder account.',
      'Duidelijkere melding als zoeken even niet lukt.',
    ],
  },
  {
    version: '1.0.0', date: '21 december 2026', title: 'Hallo, Vinyl van Hemel',
    intro: 'Je platencollectie, altijd op zak.',
    items: [
      'Blader door je albums, artiesten en wishlist, of kantel je iPhone voor Cover Flow.',
      'Voeg platen toe door te zoeken, een barcode te scannen of een foto van de hoes te maken.',
      'Bewaar een rating, notities en nummers bij elke plaat.',
      'Maak een volledige backup of een Excel-lijst voor in iCloud Drive.',
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].version;
