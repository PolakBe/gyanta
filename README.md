# Gyantakalkulátor

Magyar nyelvű, mobilbarát statikus oldal; nincs szerveroldali kód vagy adatküldés. A kalkulátor mezői frissítéskor alaphelyzetbe állnak. A keverési napló az adott böngészőben és webcímen marad, és Excelben megnyitható CSV-ként letölthető.

## Helyi indítás

```sh
python3 -m http.server 8000
```

Nyisd meg: <http://localhost:8000/>. A böngésző JavaScript-moduljai miatt ne közvetlenül fájlként nyisd meg az oldalt.

Tesztek (Node.js 18+): `node --test`.

## Számítások

- Keverés: a gyártói A:B arányból és egy ismert A, B vagy összmennyiségből.
- Rétegrend: száraz szál = terület × g/m² × rétegszám; bekevert gyanta = száraz szál × megadott gyanta/szál tömegarány. A szén-, aramid- és E-üvegszálas presetek 50 térfogat% szállal és 1,10 g/ml epoxisűrűséggel számolt, módosítható infúziós becslések. A robbantott rétegnézet sematikus.
- Segédanyagok: mennyiség × fajlagos gyantaigény. Csőnél a telt belső térfogat és a bekevert gyanta sűrűsége adja a tömeget. A letépőszövethez 80 g/m² a felülírható modellbecslés; a PP180 + FM100 kombinált 700 g/m²-es presetet ne számold össze ugyanazon két anyag külön soraival. A források és feltételezések az oldalon találhatók.
- Adagok: maximális mennyiség esetén teljes adagok + maradék, megadott körszámnál egyenlő adagok. A maximális biztonságos adag megállapításához a gyártói előírást kövesd.
- Napló: az A vagy B mező módosításakor a kalkulátor összeadja a komponenseket, az össz módosításakor a beállított arányból bontja az adagot. A ténylegesen rögzített összmennyiség és körök alapján újraosztja a maradékot; a beállított maximumot nem lépi át. Új gyártáshoz exportáld a régi naplót, majd indíts újat.

## GitHub Pages

A GitHub-repó feltöltése után: **Settings → Pages → Deploy from a branch → main → / (root)**. Az oldal a Pages által kiírt címen lesz elérhető.
