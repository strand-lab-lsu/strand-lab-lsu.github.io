"""Weekly update of the publication list and collaborators in index.html.
Looks up both PIs in ORCID, Crossref and PubMed, reads each new paper's details from Crossref,
keeps the ones that match the keywords in config.json, and never changes entries already listed."""
import html, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(HERE, "index.html")
cfg = json.load(open(os.path.join(HERE, "config.json"), encoding="utf-8"))
log = []

def say(line):
    print(line); log.append(line)

def get(url):
    for wait in (2, 8, 0):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "lab-website-updater/1.0"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            err = e
        except Exception as e:
            err = e
        if wait: time.sleep(wait)
    raise RuntimeError(f"{url.split('?')[0]}: {err}")

def plain(s):
    s = unicodedata.normalize("NFKD", html.unescape(s or "").replace("²", "2"))
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c)).lower()).strip()

def tidy(s):
    s = html.unescape(re.sub(r"<[^>]+>", "", html.unescape(s or "")))
    s = re.sub(r"\s+", " ", s).strip().rstrip(".")
    return re.sub(r"\s+\)", ")", re.sub(r"GSM\s?2\b", "GSM²", s)).replace("\u2010", "-")

# ---------- where to look ----------
def from_orcid(p):
    d = get(f"https://pub.orcid.org/v3.0/{p['orcid']}/works") or {}
    for g in d.get("group", []):
        for x in (g.get("external-ids") or {}).get("external-id", []):
            if x["external-id-type"] == "doi": yield x["external-id-value"]

def from_crossref(p):
    q = urllib.parse.urlencode({"filter": f"orcid:{p['orcid']},from-pub-date:{cfg['start_year']}", "rows": 200, "select": "DOI"})
    for i in get("https://api.crossref.org/works?" + q)["message"]["items"]: yield i["DOI"]

def from_pubmed(p):
    base = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
    q = urllib.parse.urlencode({"db": "pubmed", "retmode": "json", "retmax": 200, "term": f"{p['pubmed']}[Author]"})
    ids = get(base + "esearch.fcgi?" + q)["esearchresult"]["idlist"]
    if not ids: return
    time.sleep(1)
    r = get(base + "esummary.fcgi?" + urllib.parse.urlencode({"db": "pubmed", "retmode": "json", "id": ",".join(ids)}))["result"]
    for i in ids:
        for x in r[i].get("articleids", []):
            if x["idtype"] == "doi": yield x["value"]

# ---------- the page ----------
page = open(PAGE, encoding="utf-8").read()
def block(name):
    m = re.search(r"const " + name + r"=(\[\n.*?\n\]);", page, re.S)
    if not m: sys.exit(f"Could not find the {name} list in index.html")
    return m, json.loads(m[1])
m, pubs = block("pubs")

def doi_of(u):
    return re.sub(r"^https?://(dx\.)?doi\.org/", "", u.strip()).lower()
have = {doi_of(p["u"]) for p in pubs}
titles = {plain(p["t"]) for p in pubs}
never = {doi_of(d) for d in cfg["never_include"]}
always = [doi_of(d) for d in cfg["always_include"]]

found, ok = dict.fromkeys(always), 0
for p in cfg["people"]:
    for src in (from_orcid, from_crossref, from_pubmed):
        try:
            n = [doi_of(d) for d in src(p)]; ok += 1
            say(f"- {p['name']}, {src.__name__[5:]}: {len(n)} records"); found.update(dict.fromkeys(n))
        except Exception as e:
            say(f"- {p['name']}, {src.__name__[5:]}: not available this time ({e})")
if not ok: sys.exit("No source answered; the page is unchanged.")

# ---------- turn a Crossref record into a list entry ----------
def is_pi(fam, giv):
    f, g = plain(fam), plain(giv)[:1]
    return "Cordoni FG" if f == "cordoni" and g == "f" else "Missiaggia M" if f == "missiaggia" and g == "m" else None
PIS = {"Cordoni FG", "Missiaggia M"}
known = {plain(a): a for p in pubs for a in p["a"]}
def people(w):
    return [a for a in w.get("author", []) if a.get("family") or a.get("name")]
def author(a):
    fam, giv = (a.get("family") or a.get("name")).strip(), (a.get("given") or "").strip()
    if is_pi(fam, giv): return is_pi(fam, giv)
    ini = "".join(x[0] for x in re.split(r"[\s.\-‐]+", giv) if x).upper()
    fam = cfg.get("same_person", {}).get(fam, fam)
    for k in (ini, ini[:1]):                       # reuse the spelling already in the list
        if plain(f"{fam} {k}") in known: return known[plain(f"{fam} {k}")]
    return f"{fam} {ini}".strip()

TOPICS = [("M", r"microdosim|nanodosim|lineal energy|radiation quality|detector|dosimet"),
          ("S", r"monte carlo|simulat|topas|geant4|spectra"),
          ("D", r"stochastic|gsm|dna damage|survival|repair|mechanistic|radiobiolog"),
          ("A", r"machine learning|deep learning|neural|artificial intell|\bml\b"),
          ("C", r"patient|clinical|toxicit|ntcp|complication|treatment")]
def entry(w):
    t = tidy((w.get("title") or [""])[0])
    dates = [(w.get(k) or {}).get("date-parts", [[None]])[0][0] for k in ("published", "issued")]
    j = tidy((w.get("container-title") or [""])[0]) or tidy((w.get("institution") or [{}])[0].get("name", "")) or "Preprint"
    k = "E" if re.match(r"(editorial|in regard|response to|reply)", plain(t)) else "".join(c for c, r in TOPICS if re.search(r, t.lower())) or "D"
    return {"t": t, "a": [author(a) for a in people(w)], "j": (j + " " + (w.get("volume") or "")).strip(), "y": next((d for d in dates if d), 0), "u": "https://doi.org/" + w["DOI"], "k": k}

words = re.compile(r"\b(" + "|".join(re.escape(plain(k)) for k in cfg["keywords"]) + ")")
new, names, skipped = [], {}, []
for d in found:
    if d in have or d in never: continue
    try: r = get("https://api.crossref.org/works/" + urllib.parse.quote(d, safe="/"))
    except Exception as e: say(f"- {d}: could not be read ({e})"); continue
    if not r: continue                              # not a Crossref DOI, such as arXiv or a dataset
    w = r["message"]
    if w.get("type") not in ("journal-article", "proceedings-article", "book-chapter", "posted-content"): continue
    e = entry(w); text = plain(e["t"] + " " + e["j"] + " " + (w.get("abstract") or ""))
    if not e["t"] or not PIS & set(e["a"]): continue
    if d not in always:
        if plain(e["j"]).startswith(tuple(plain(j) for j in cfg.get("editorials_only_from", [])) or ("\0",)) and not plain(e["t"]).startswith("editorial"): continue
        if e["y"] < cfg["start_year"] or re.match(r"(erratum|corrigendum|correction)", plain(e["t"])): continue
        if not words.search(text): skipped.append(f"{e['t']} ({d})"); continue
    if plain(e["t"]) in titles: continue            # preprint of a paper already listed, or the reverse
    titles.add(plain(e["t"])); have.add(d); new.append(e)
    for a, raw in zip(e["a"], people(w)):
        names[a] = f"{raw.get('given', '')} {raw.get('family') or raw.get('name')}".strip()

say(f"\n**{len(new)} new publication(s)**")
for e in new: say(f"- {e['y']} [{e['k']}] {e['t']} | {e['j']} | {', '.join(e['a'][:8])} ({e['u']})")
if skipped:
    say(f"\n{len(skipped)} left out because no keyword matched. To add one, put its DOI in always_include:")
    for s in skipped: say("- " + s)

def dump(rows):
    return "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False).replace("</", "<\\/") for r in rows) + "\n]"
if new:
    pubs = sorted(new + pubs, key=lambda p: -p["y"])
    page = page[:m.start(1)] + dump(pubs) + page[m.end(1):]
    m2, co = block("co"); listed = {c[0] for c in co}; count = {}
    for p in pubs:
        if len(p["a"]) <= cfg["ignore_papers_with_more_authors_than"]:
            for a in p["a"]: count[a] = count.get(a, 0) + 1
    add = [a for a, n in count.items() if n >= cfg["new_collaborator_after"] and a in names and a not in listed and a not in PIS]
    for a in add:
        co.append([a, names[a], ""]); say(f"- New collaborator: {names[a]}. You can add their institution in index.html.")
    if add: page = page[:m2.start(1)] + dump(co) + page[m2.end(1):]
    open(PAGE, "w", encoding="utf-8").write(page)
open(os.path.join(HERE, "last-checked.txt"), "w").write(time.strftime("%Y-%m-%d") + "\n")
if os.environ.get("GITHUB_STEP_SUMMARY"):
    open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8").write("\n".join(log) + "\n")
