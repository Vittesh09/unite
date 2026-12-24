"""Makes src/data/towns.json from GeoNames (CC BY 4.0): towns in India above 15,000 people, and elsewhere above 50,000.

python3 -I scripts/build-towns.py FOLDER   # with cities15000.txt, admin1CodesASCII.txt and countryInfo.txt from
                                           # https://download.geonames.org/export/dump/
"""
import json, math, sys, unicodedata
from pathlib import Path

folder = Path(sys.argv[1])
rows = lambda name: [line.split('\t') for line in (folder / name).read_text(encoding='utf-8').splitlines() if line and not line.startswith('#')]
states = {code[3:]: name for code, name, *_ in rows('admin1CodesASCII.txt') if code.startswith('IN.')}
countries = {r[0]: r[4] for r in rows('countryInfo.txt')}
# Large countries where many towns share a name, so their towns go by state.
BY_STATE = {'US': 'USA', 'CA': 'Canada', 'AU': 'Australia', 'GB': 'UK'}
within = {code: name for code, name, *_ in rows('admin1CodesASCII.txt') if code[:2] in BY_STATE}
# Names in common use, and entries that are a part of another city or carry a whole district's people.
RENAME = {'Sholapur': 'Solapur', 'New York City': 'New York', 'Quilon': 'Kollam', 'Cuddapah': 'Kadapa', 'Panjim': 'Panaji', 'Madgaon': 'Margao'}
SKIP = {'Rasapudipalem', 'Kanayannur', 'Najafgarh', 'New Delhi', 'Pimpri', 'Narela'}
SMALL = {'Kallakurichi': 50000, 'Nowrangapur': 30000, 'Bilimora': 53000}
KEEP = {'Navi Mumbai'}
# Phones that haven't been updated only know these zones by an older name. Newer ones know both.
OLDER = {'Europe/Kyiv': 'Europe/Kiev', 'America/Nuuk': 'America/Godthab'}
plain = lambda s: ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).replace('’', "'")

towns = []
for r in rows('cities15000.txt'):
    name, lat, lon, kind, country, people = plain(r[1]), float(r[4]), float(r[5]), r[7], r[8], int(r[14] or 0)
    if not name.isascii():
        name = r[2]
    name = RENAME.get(name, name)
    home = country == 'IN'
    if people < (15000 if home else 50000) or (home and name in SKIP) or (kind in ('PPLX', 'PPLL', 'PPLQ', 'PPLR', 'PPLH', 'PPLW') and name not in KEEP):
        continue
    if home:
        people = SMALL.get(name, people)
    state = within.get(f'{country}.{r[10]}')
    region = states[r[10]] if home else f'{state}, {BY_STATE[country]}' if state else countries[country]
    towns.append((people, name, region, lat, lon, OLDER.get(r[17], r[17])))
towns.sort(key=lambda t: -t[0])

near = lambda a, b: math.hypot(a[3] - b[3], (a[4] - b[4]) * math.cos(math.radians(a[3]))) * 111 < 10
seen, kept = {}, []
for t in towns:
    twins = seen.setdefault((t[1], t[2]), [])
    if any(near(t, other) for other in twins):
        continue
    twins.append(t)
    kept.append(t)

# Most people first. By region, so that its name is written once: "name|lat|lon|size|zone;…". The time zone is a number
# in the list of zones, left out when it is the same as for the town before.
out, zones, last = {}, [], {}
for people, name, region, lat, lon, zone in kept:
    size = 3 if people >= 3e6 else 2 if people >= 8e5 else 1 if people >= 1e5 else 0
    if zone not in zones:
        zones.append(zone)
    out.setdefault(region, []).append(f'{name}|{lat:.2f}|{lon:.2f}|{size}' + ('' if last.get(region) == zone else f'|{zones.index(zone)}'))
    last[region] = zone
data = Path(__file__).resolve().parent.parent / 'src/data'
write = lambda name, what: (data / name).write_text(json.dumps(what, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
write('towns.json', {'zones': zones, 'towns': {k: ';'.join(v) for k, v in out.items()}})
# The largest city in each time zone, for where to start before anyone has said where they are.
largest = {}
for people, name, region, lat, lon, zone in kept:
    largest.setdefault(zone, [name, round(lat, 2), round(lon, 2)])
write('zone-cities.json', largest)
print(len(kept), 'places,', sum(1 for t in kept if t[2] in states.values()), 'in India,', (data / 'towns.json').stat().st_size, 'bytes,', len(largest), 'zones')
