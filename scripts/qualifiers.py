"""One-time UVS archive import. Run from the repo root with a local cache directory.
Only public tournament handles, results, Legend codes and opaque keys are retained.
"""
from collections import Counter
import ast
import gzip
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
cities = {
    291931: "Houston", 365708: "Bologna", 365709: "Las Vegas", 501773: "Lille",
    502327: "Atlanta", 559231: "Sydney", 600265: "Vancouver", 667904: "Utrecht",
    683264: "Hartford", 857452: "Barcelona", 889532: "Singapore", 889549: "Los Angeles",
}
cards = {}
for line in Path("src/legend-data.ts").read_text().splitlines():
    if line.startswith("add("):
        code, name, title, *_ = ast.literal_eval(line[3:])
        cards[name + ", " + title] = code


def fetch(url, file):
    path = cache / file
    if not path.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "Riftline/1.0 (+https://riftbound.qdev.gg)"})
        with urllib.request.urlopen(req, timeout=45) as res:
            path.write_bytes(res.read())
        time.sleep(1)
    return path.read_text()


def rows(r, kind):
    result = []
    page = 1
    while page:
        suffix = "" if page == 1 else f"&page={page}"
        url = f"https://api.cloudflare.riftbound.uvsgames.com/hydraproxy/api/v2/tournament-rounds/{r}/{kind}/paginated/?page_size=3000{suffix}"
        data = json.loads(fetch(url, f"{r}-{kind}" + ("" if page == 1 else f"-{page}")))
        result.extend(data["results"])
        page = data["next_page_number"]
    assert len(result) == data["count"] == len({m["id"] for m in result})
    return result


# Preserve already shared Stuttgart profile URLs.
eu = {s["player"]["id"]: 'eu-' + str(s["user_event_status"]["id"]) for s in rows(1570555, "standings")
      if not s["user_event_status"]["is_guest"]}


def archive(i, city):
    url = f"https://locator.riftbound.uvsgames.com/events/{i}"
    page = fetch(url, str(i)).replace(chr(92) + '"', '"')
    start = re.search('"start_datetime":"(.*?)"', page)[1]
    rounds = list(dict.fromkeys(re.findall(r'"id":(\d+),"round_number":(\d+)', page)))
    swiss = 9 if city == "Houston" else 13
    assert len(rounds) == (15 if swiss == 9 else 16)
    board = rows(rounds[swiss-1][0], 'standings')
    players, ranks, pairs, index = [], [], [], {}
    end = start
    disqualified = set()

    def entrant(p, rank=0):
        status = p['user_event_status']
        sid = status['id']
        if status.get('registration_status') == 'DISQUALIFIED':
            disqualified.add(sid)
        if sid in index:
            return index[sid]
        uid = p['player']['id']
        key = eu.get(uid, f'uvs-{uid}')
        if status['is_guest'] or (status['user'] or {}).get('id') != uid:
            key = f'guest-{i}-{sid}'
        handle = ' '.join((status['best_identifier'] or 'Unnamed entrant').split())
        card = status['deck_defining_card']
        index[sid] = len(players)
        players.append([key, handle, cards[card['name']] if card else None])
        ranks.append(rank)
        return index[sid]

    for row in board:
        entrant(row, row['rank'])
    for r, num in rounds:
        for m in rows(r, 'matches'):
            sides = m['player_match_relationships']
            if not sides or m['status'] != 'COMPLETE' or m['is_ghost_match']:
                continue
            a = entrant(sides[0])
            b = entrant(sides[1]) if len(sides) == 2 else -1
            if b < 0 and not m['match_is_bye']:
                continue  # administrative loss without an opponent
            if m['match_is_bye']:
                result = 'bye'
            elif m['match_is_loss']:
                result = 'double-loss'
            elif m['match_is_intentional_draw'] or m['match_is_unintentional_draw']:
                result = 'draw'
            else:
                assert m['winning_player'] in [p['player']['id'] for p in sides], m['id']
                result = 'a' if sides[0]['player']['id'] == m['winning_player'] else 'b'
            scores = [m['games_won_by_winner'] or 0, m['games_won_by_loser'] or 0]
            if result == 'b':
                scores.reverse()
            pairs.append([int(num), a, b, result, str(m['id']), *scores])
            end = max(end, m['updated_at'])
    # A handful of re-pairings have two completed tables for one player.
    # Exclude both claims when the public feed cannot resolve which counted.
    seen = Counter((m[0], p) for m in pairs for p in m[1:3] if p >= 0)
    pairs = [m for m in pairs if all(seen[m[0], p] == 1 for p in m[1:3] if p >= 0)]
    assert len({p[0] for p in players}) == len(players)
    assert len([r for r in ranks if 0 < r <= 64]) == 64
    info = dict(id=f'uvs-{i}', url=url, name=f'Regional Qualifier · {city}', city=city, start=start,
                swiss=swiss, cut=64 if swiss == 9 else 8, listed=True, type='REGIONAL_QUALIFIER',
                format='CONSTRUCTED', pool=['Origins','Spiritforged','Unleashed','Vendetta'][sum(
                    start[:10] >= date for date in ['2026-02-13','2026-05-08','2026-07-31'])])
    print(city, len(players), len(pairs), flush=True)
    event = dict(info=info, players=players, pairs=pairs, ranks=ranks, end=end)
    if disqualified:
        event['disqualified'] = sorted(players[index[sid]][0] for sid in disqualified)
    return event


if __name__ == '__main__':
    events = [archive(i, city) for i, city in cities.items()]
    raw = json.dumps(events, ensure_ascii=False, separators=(',', ':')).encode()
    Path("archive/qualifiers.gz").write_bytes(gzip.compress(raw, mtime=0))
