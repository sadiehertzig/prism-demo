"""Verify the frozen v0.6.6 catalog and project it into the viewer's public fields.

Inputs are local exports, with one row per desalted parent connectivity. The
browser uses the fitted models' saved A and B predictions. Rounding target
probabilities and raw synergy before calculating A would change its ranks.
"""
import csv
import hashlib
import math
import re
from pathlib import Path
from xml.etree import ElementTree as ET

from rdkit import Chem, DataStructs, rdBase
from rdkit.Chem import rdFingerprintGenerator
from rdkit.Chem.Draw import rdMolDraw2D
from rdkit.Chem.Scaffolds import MurckoScaffold


MASTER = "prism2_v05_master_integrated_catalog.csv"
MASTER_SHA256 = "8827f846d6d48a954e19b6bc1d3924163d6d344684d3a4af2f0953776825f2b8"
TARGETS = (
    "SIRT1_act", "AMPK_act", "Nrf2_ago", "NQO2_inh", "ESRRA_ago",
    "PDE4D_inh", "GSK3B_inh", "MTOR_inh", "SIRT2_mod", "BACE1_inh",
)
STOCK = {"VERIFIED_100mM_WATER", "VERIFIED_100mM_ETHANOL"}
ANCHOR = "LUKBXSAWLPMMSZ"
PHENOL = Chem.MolFromSmarts("[OX2H][c]")
FINGERPRINT = rdFingerprintGenerator.GetMorganGenerator(radius=2, fpSize=2048)


def _read(file):
    with file.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def _parent(row):
    mol = Chem.MolFromSmiles(row["smiles"])
    assert mol is not None, row["pert_iname"]
    if len(Chem.GetMolFrags(mol)) > 1:
        mol = max(Chem.GetMolFrags(mol, asMols=True), key=lambda m: m.GetNumHeavyAtoms())
    return mol


def _structure(mol):
    """Rebuild a transparent SVG from just the drawing geometry, including wedges."""
    drawer = rdMolDraw2D.MolDraw2DSVG(260, 126)
    opt = drawer.drawOptions()
    opt.clearBackground = False
    opt.bondLineWidth = 1.4
    opt.padding = 0.055
    opt.useBWAtomPalette()
    drawer.DrawMolecule(mol)
    drawer.FinishDrawing()

    drawing = ET.Element("svg", xmlns="http://www.w3.org/2000/svg",
                         viewBox="0 0 260 126", fill="#273e3a")
    for path in ET.fromstring(drawer.GetDrawingText()):
        assert path.tag == "{http://www.w3.org/2000/svg}path"
        line = ET.SubElement(drawing, "path", d=" ".join(path.attrib["d"].split()))
        style = path.get("style", "")
        if "fill:none" in style:
            line.set("fill", "none")
        if "stroke-width:" in style:
            line.set("stroke", "#273e3a")
            line.set("stroke-width", re.search(r"stroke-width:([\d.]+)px", style)[1])
    assert len(drawing)
    return ET.tostring(drawing, encoding="unicode")


def _flag(record, field):
    return {"True": True, "False": False}[record[field]]


def prepare(directory: Path) -> dict:
    if not __debug__:
        raise RuntimeError("Verification requires Python assertions. Run without -O.")
    master = directory / MASTER
    assert hashlib.sha256(master.read_bytes()).hexdigest() == MASTER_SHA256, "Unexpected catalog revision"
    catalog = _read(master)
    by_key = {d["inchikey14"]: d for d in catalog}
    assert len(catalog) == len(by_key) == 6625
    expression = _read(directory / "catalog_6625_measured_l1000_v06.csv")
    by_expression = {d["inchikey14"]: d for d in expression}
    assert len(expression) == len(catalog) and by_expression.keys() == by_key.keys()
    positives = {d["inchikey14"] for d in _read(directory / "worm_amyloid_paralysis_verified_v052.csv")}
    assert len(positives) == 21 and len(positives & by_key.keys()) == 19

    reference = _parent(by_key[ANCHOR])
    reference_scaffold = MurckoScaffold.MurckoScaffoldSmiles(mol=reference)
    reference_fp = FINGERPRINT.GetFingerprint(reference)
    rows, feasible, shortlist = [], [], []
    structures = {}
    for record in catalog:
        key = record["inchikey14"]
        name = record["pert_iname"]
        mol = _parent(record)
        # Some original InChIKeys describe multiple fragments. PRISM scores
        # the largest fragment and matches on its first 14 InChIKey letters.
        with rdBase.BlockLogs():
            computed_key = Chem.MolToInchiKey(mol)[:14]
        assert key == computed_key == record["parent_desalted_inchikey"][:14], name
        same = MurckoScaffold.MurckoScaffoldSmiles(mol=mol) == reference_scaffold
        phenols = len(mol.GetSubstructMatches(PHENOL))
        assert phenols == int(record["phenolic_ohs"]), key
        similarity = float(record["tanimoto_2d_resveratrol"])
        calculated = DataStructs.TanimotoSimilarity(FINGERPRINT.GetFingerprint(mol), reference_fp)
        assert math.isclose(similarity, calculated, abs_tol=0.000500001), key
        # The research mask uses the exported three-decimal similarity.
        discovery = phenols == 0 and similarity < 0.20 and not same

        a, b = float(record["axis_a_v05_score"]), float(record["axis_b_v06_score"])
        joint = round(math.sqrt(a * b), 4)
        assert joint == float(record["prism2_v05_joint_score"]) == float(record["prism2_v05_clean_pu_joint_score"]), key
        assert a == float(record["axis_a_v05_clean_pu_score"]), key
        targets = [float(record["prob_v05_clean_pu_" + task]) for task in TARGETS]
        c = float(record["axis_c_whole_worm_bioaccum_prob"])
        assert c == float(record["axis_c_worm_bioaccum_prob"]), key
        assert all(0 <= x <= 1 for x in (a, b, c, joint, *targets)), key

        measured = _flag(record, "has_measured_l1000")
        z = float(record["l1000_v06_with_fallback_z"])
        source = by_expression[key]
        assert name == source["pert_iname"] and math.isfinite(z), key
        assert measured == _flag(source, "has_measured_l1000") == bool(record["measured_l1000_z_sum"]), key
        if measured:
            assert z == float(record["measured_l1000_z_sum"]), key
            assert math.isclose(z, float(source["measured_l1000_z_sum"]), abs_tol=0.000050001), key
        positive = key in positives
        assert positive == _flag(record, "is_adjudicated_abeta_paralysis_v052"), key
        launched = record["clinical_phase"] == "Launched"
        assert launched == float(record["is_launched_binary"]), key

        assay = _flag(record, "worm_assay_eligible")
        stock = record["dmso_free_stock_status"] in STOCK
        assert (assay and stock) == _flag(record, "zero_dmso_100mM_stock_eligible"), key
        candidate = discovery and assay and stock
        selected = candidate and a >= 0.55 and b >= 0.62
        if candidate:
            feasible.append(record)
        if selected:
            shortlist.append(record)
        if selected or positive or name in {"levobunolol", "timolol", "aspirin"}:
            structures[key] = _structure(mol)
        rows.append([name, key, a, b, joint, discovery, assay, stock, measured, z,
                     positive, targets, c, phenols, similarity, same, launched])

    assert rows == sorted(rows, key=lambda r: (-r[4], r[1]))
    assert [sum(r[i] for r in rows) for i in (5, 6, 7, 8, 10, 15, 16)] == [5865, 2986, 711, 3467, 19, 12, 2344]
    assert sum(r[5] and r[10] for r in rows) == 11
    assert sum(r[6] and r[7] for r in rows) == 317
    # Check the separate sensitivity analysis reported in Methods. Only its
    # aggregate AUROC is shown. Keep these alternate scores out of the payload.
    fallback_free = [(float(record["prism2_v06_no_l1000_fallback_joint_score"]), x[10])
                     for record, x in zip(catalog, rows) if x[5]]
    pos = [v for v, label in fallback_free if label]
    bg = [v for v, label in fallback_free if not label]
    wins = sum((v > w) + 0.5 * (v == w) for v in pos for w in bg)
    assert round(wins / (len(pos) * len(bg)), 4) == .6260
    assert len(feasible) == 289 and len(shortlist) == 30 and len(structures) == 51
    assert feasible == _read(directory / "prism2_v052_selleck_verified_zero_dmso_catalog_hits.csv")
    assert shortlist == _read(directory / "prism2_v05_dmso_free_shortlist.csv")
    assert [d["pert_iname"] for d in shortlist[:4]] == ["memantine", "vernakalant", "ramelteon", "cutamesine"]
    return {"rows": rows, "structures": structures}
