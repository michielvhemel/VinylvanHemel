# Vinyl van Hemel

Web-app (PWA) voor de iPhone, zonder build-stap. GitHub Pages zet `main` direct live.

## Bij elke update van de app

1. Zet in `js/changelog.js` een nieuw blok bovenaan `CHANGELOG`. Dat nummer is meteen het versienummer in de app (`APP_VERSION`).
2. Zet hetzelfde nummer in `VERSION` in `sw.js`, anders pakt de iPhone de update niet op. Voeg nieuwe bestanden toe aan `SHELL`.

Schrijf het blok zoals Apple zijn updates beschrijft, in het Nederlands: een korte titel, één zin met wat het oplevert, en één tot vier punten die de gebruiker merkt. Geen bestandsnamen of techniek, en niets beloven wat niet klopt.

Elke grote verandering krijgt een eigen blok. Kleine correcties mogen als punt mee in de eerstvolgende versie. Een versie die al live staat, verander je niet meer.

Wijzigingen in alleen `voorbeeld/` (het voorbeeldvenster voor de Mac) of documentatie krijgen geen nieuwe versie.
