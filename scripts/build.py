"""Build the portable PRISM viewer from a local research snapshot."""
import argparse
import csv
import hashlib
import json
import re
from pathlib import Path
from prepare import MASTER, prepare

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "28987e2cf1ffc605b1ea0f661a4a9c2ac1d25cfe"
METHODS = {
    "j": "PRISM Joint (v0.6 Clean-SAR + PU + Full L1000)",
    "a": "Mechanism Score Alone (v0.6 Two-Modality Axis A)",
    "b": "Human-Exposure Score Alone (Axis B v0.6 MDR1-Efflux)",
    "m": "Marketed Approval Flag ('Launched')",
    "p": "Phenolic OH Count Baseline (RDKit fr_phenol)",
}
COHORTS = {
    "disc": "Adjudicated Zero-Phenol Amyloid-Paralysis",
    "all": "All Adjudicated Amyloid-Paralysis",
    "other": "Non-Anchor Adjudicated Amyloid-Paralysis",
    "measured": "Directly-Measured L1000 Zero-Phenol",
    "launched": "Within-Marketed 'Launched' Drugs — Adjudicated",
}

def read(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))

def score_inputs(folder, rows):
    """Only numeric predictions and structural flags, aligned by parent key."""
    catalog = {r["inchikey14"]: r for r in read(folder / MASTER)}
    columns = (
        "polypharm_v05_synergy", "structural_phase2_softspot_resistance",
        "oral_f_prob", "hia_prob", "caco2_papp_1e6_cm_s", "hlm_clint_mL_min_kg",
        "bbb_prob", "pred_logBB", "pred_mdr1_log10_er", "cns_mpo",
        "dili_risk_prob", "herg_risk_prob", "pains_flag", "reactive_alert",
    )
    # The main snapshot is already pinned. Keep the explanatory inputs separate.
    values = [[float(catalog[row[1]][c]) for c in columns] for row in rows]
    assert all(v[-1] in (0, 1) and v[-2] in (0, 1) for v in values)
    return json.dumps(values, allow_nan=False, separators=(",", ":"))

def evaluate(rows, column):
    # Top-K breaks ties by connectivity. AUROC and AP treat equal scores together.
    ranked = sorted(rows, key=lambda x: (-x[column], x[1]))
    n = len(ranked)
    p = sum(x[10] for x in ranked)
    k1, k5 = round(.01*n), round(.05*n)
    tp = 0
    auc = ap = 0.
    i = 0
    while i < n:
        end = i + 1
        while end < n and ranked[end][column] == ranked[i][column]:
            end += 1
        pos = sum(x[10] for x in ranked[i:end])
        tp += pos
        ap += pos * tp / end
        auc += pos * (n-end-(p-tp)+.5*(end-i-pos))
        i = end
    return [n, p, k1, k5, sum(x[10] for x in ranked[:k1]), sum(x[10] for x in ranked[:k5]),
            round(auc/p/(n-p),4), round(ap/p,4)]

def evidence(folder, rows):
    ledger = read(folder / "worm_amyloid_paralysis_verified_v052.csv")
    ids = {r[1] for r in rows}
    refs = {}
    for entry in ledger:
        k = entry["inchikey14"]
        if k not in ids:
            continue
        pmid = entry["verified_pmid_or_doi"]
        # Wu et al., J Neurosci 2006, Table 2. Correct only the citation.
        if k == "FPUXKXIZEIDQKW":
            pmid = "17167099"
        assert re.fullmatch(r"\d+|10\.\d+/[\w.]+", pmid)
        refs[k] = pmid
    assert len(ledger) == 21 and len(refs) == 19
    assert {r[1] for r in rows if r[10]} == set(refs)
    base = read(folder / "frozen_baseline_comparison_v052.csv")
    # Normalize the historical product version in the research export only.
    for row in base:
        row["method"] = re.sub(r"^PRISM \d+\.\d+ Joint ", "PRISM Joint ", row["method"])
    checks = {}
    columns = ["n_evaluated","n_positives","k_top_1pct","k_top_5pct","hits_top_1pct","hits_top_5pct","AUROC","AUPRC"]
    groups = dict(all=rows, disc=[x for x in rows if x[5]], other=[x for x in rows if x[1]!="LUKBXSAWLPMMSZ"],
                  measured=[x for x in rows if x[5] and x[8]], launched=[x for x in rows if x[5] and x[16]])
    for code, prefix in COHORTS.items():
        checks[code] = {}
        for method, label in METHODS.items():
            match = [r for r in base if r["cohort"].startswith(prefix) and r["method"]==label]
            if not match:
                continue
            row, = match
            metrics = evaluate(groups[code], dict(j=4,a=2,b=3,m=16,p=13)[method])
            assert metrics == [float(row[c]) for c in columns], (code,method,metrics,row)
            checks[code][method] = metrics + [float(row["AUROC_95CI_low"]),float(row["AUROC_95CI_high"])]
        assert {"j","a","b"}.issubset(checks[code])
    assert checks["disc"]["j"][:8]==[5865,11,59,293,1,4,.6262,.0118]
    report = json.loads((folder / "v05_literature_upgrade_lift.json").read_text())
    assert report["primary_deployed_model"].startswith("v0.6.6 Frozen")
    sirt = report["SIRT1_act_clean_pu_metrics"]
    assert (sirt["actives"], sirt["scaffold_oof_auroc"]) == (218, .8479)
    assert round(.75 * (218/400)**.5 * 2 * (.8479 - .5), 4) == .3853
    assert len(base) == report["n_total_comparisons_evaluated"] == 174
    assert sum(map(len, checks.values())) == 24
    expr = report["l1000_v06_connectivity_cv"]
    assert (expr["n_measured_catalog_total"], expr["n_unprofiled_catalog_total"],
            expr["scaffold_oof_pearson_r"]) == (3467, 3158, .0299)
    meta = json.loads((folder / "neuromuscular_signature_meta.json").read_text())
    assert meta["active_dose_sigs_used"] == sum(meta["cell_line_breakdown"].values()) == 33
    assert len(meta["up_uuids"]) == len(meta["down_uuids"]) == 150
    paired = report["paired_bootstrap_joint_minus_exposure"]["adjudicated_full_catalog_clean_pu"]
    assert paired=={"auroc_diff":-.1385, "ci95":[-.3936,.0831]}
    return dict(refs=refs, checks=checks, paired=paired)

def build(folder, original=None):
    if not __debug__:
        raise RuntimeError("Run without -O to retain the numerical assertions")
    data = prepare(folder)
    data.update(evidence(folder,data["rows"]), revision=SOURCE)
    assert set(data)=={"rows","structures","refs","checks","paired","revision"}
    assert all(len(r)==17 and len(r[11])==10 and re.fullmatch("[A-Z]{14}",r[1]) for r in data["rows"])
    if original:
        old = original.read_text(encoding="utf8")
        fonts = old.split("<style>",1)[1].split(":root",1)[0]
        license_text = old.split('id="licenses">',1)[1].split("</script>",1)[0]
        license_text = "\n".join(line.rstrip() for line in license_text.split("\n"))
    else:
        fonts = (ROOT / "src" / "fonts.css").read_text(encoding="utf8")
        license_text = (ROOT / "src" / "licenses.txt").read_text(encoding="utf8")
    assert fonts.count("@font-face")==2 and "OFL" in license_text
    def src(name):
        return (ROOT / "src" / name).read_text()
    html=src("page.html")
    for tag,body in {"FONTS":fonts,"LICENSES":license_text,"CSS":src("style.css"),
                     "MODEL":src("model.js"),"VIEW":src("view.js"),
                     "CALCS":src("calculations.js"),"INPUTS":score_inputs(folder,data["rows"]),
                     "DATA":json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(",",":")).replace("<",r"\u003c")}.items():
        assert html.count("{{"+tag+"}}")==1
        html=html.replace("{{"+tag+"}}",body)
    assert len(html)<5_000_000 and "drugbank_id" not in html.lower()
    print(f'{len(data["rows"]):,} scores, {len(data["refs"])} positive references, {sum(map(len,data["checks"].values()))} benchmark checks.')
    print("index.html SHA256",hashlib.sha256(html.encode()).hexdigest())
    (ROOT/"index.html").write_text(html,encoding="utf8")

def build_from_snapshot(snapshot_html: Path):
    """Rebuild index.html from src/* while preserving pinned DATA, INPUTS, FONTS and LICENSES."""
    if not __debug__:
        raise RuntimeError("Run without -O to retain the numerical assertions")
    existing = snapshot_html.read_text(encoding="utf8")
    fonts = existing.split("<style>", 1)[1].split(":root", 1)[0]
    license_text = existing.split('id="licenses">', 1)[1].split("</script>", 1)[0]
    data_raw = existing.split('id="snapshot">', 1)[1].split("</script>", 1)[0]
    inputs_raw = existing.split('id="score-inputs">', 1)[1].split("</script>", 1)[0]
    data_obj = json.loads(data_raw)
    inputs_obj = json.loads(inputs_raw)
    assert data_obj["revision"] == SOURCE
    assert hashlib.sha256(data_raw.encode()).hexdigest() == "956b558bb4d49eb25ce16101d5b294ef27c1f440c7e201634fdaf3bf014d297a"
    assert hashlib.sha256(inputs_raw.encode()).hexdigest() == "e45c3b0bd0f75a8ccc8777b9f6df1c61fe1ffee8cc9161b99def398e71da9759"
    assert fonts.count("@font-face") == 2 and "OFL" in license_text
    def src(name):
        return (ROOT / "src" / name).read_text(encoding="utf8")
    html = src("page.html")
    for tag, body in {"FONTS": fonts, "LICENSES": license_text, "CSS": src("style.css"),
                      "MODEL": src("model.js"), "VIEW": src("view.js"),
                      "CALCS": src("calculations.js"), "INPUTS": inputs_raw,
                      "DATA": data_raw}.items():
        assert html.count("{{" + tag + "}}") == 1
        html = html.replace("{{" + tag + "}}", body)
    assert len(html) < 5_000_000 and "drugbank_id" not in html.lower()
    print(f'{len(data_obj["rows"]):,} pinned scores, {len(data_obj["refs"])} positive references, {sum(map(len, data_obj["checks"].values()))} benchmark checks.')
    print("index.html SHA256", hashlib.sha256(html.encode()).hexdigest())
    (ROOT / "index.html").write_text(html, encoding="utf8")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("inputs",nargs="?",type=Path)
    parser.add_argument("--original",type=Path)
    parser.add_argument("--from-snapshot",type=Path,help="Rebuild UI from src/* using pinned data in an existing index.html")
    args=parser.parse_args()
    if args.from_snapshot:
        build_from_snapshot(args.from_snapshot)
    else:
        if not args.inputs:
            parser.error("Provide an inputs directory or --from-snapshot index.html")
        build(args.inputs,args.original)
