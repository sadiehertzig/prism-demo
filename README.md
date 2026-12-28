# PRISM · From 6,625 compounds to three

*Prospective Ranking with Interpretable, Scaffold-aware Models · Plain-Language Guide (v0.6.6)*

[Open the interactive explorer](https://sadiehertzig.github.io/prism-demo/) · [Python ML pipeline](https://github.com/sadiehertzig/prism-pipeline) · [Check the results](https://sadiehertzig.github.io/prism-demo/#evidence) · [Follow a calculation](https://sadiehertzig.github.io/prism-demo/#methods) · [Stress-test the formula](https://sadiehertzig.github.io/prism-demo/#sensitivity) · [Full technical audit](AUDIT.md)

PRISM scores **6,625** existing drugs and research compounds to pick **three** untested candidates for a blinded *C. elegans* experiment. "Scaffold-aware" means PRISM tracks each molecule's core chemical backbone both to keep near-duplicates from leaking across train/validation splits and to filter out close resveratrol look-alikes. Every compound gets a **Mechanism score (`A`)**—does it act like resveratrol inside cells?—and a **Mammalian Exposure score (`B`)**—could a mammal absorb it and deliver it to the brain?—combined by geometric mean `√(A × B)` so winners must do well on both. Because computer scores cannot prove what works in living animals, my top three untested picks (**vernakalant**, **ramelteon**, and **cutamesine**) are being tested blindly at Genspace in Brooklyn.

---

## 1. Why I Built PRISM

In Alzheimer's disease, sticky amyloid-beta protein fragments build up in cells. I study microscopic roundworms (*Caenorhabditis elegans*, strain CL2006) engineered to produce human amyloid-beta in muscle cells, causing progressive adult paralysis ([Link, 1995](https://pubmed.ncbi.nlm.nih.gov/7568134/); CL2006 accumulates predominantly N-truncated Aβ3–42 directly in muscle without the human brain's β-secretase cutting step, [McColl et al., 2009](https://pubmed.ncbi.nlm.nih.gov/19574211/)). Earlier research showed resveratrol, a grape polyphenol, lowered paralysis by activating cell-cleanup pathways ([Regitz et al., 2016](https://pubmed.ncbi.nlm.nih.gov/25851110/)).

In my May 2026 pilot study (3 replicate plates × 30 worms per group, *n* = 180), starting 100 µM resveratrol after 50% paralysis cut Day-7 paralysis-plus-death from **88.9%** (80/90 worms on ethanol vehicle) to **24.4%** (22/90; pooled worm-level χ² = 76.11, φ = 0.65). As noted in that paper's limitations section, the pilot had four methodological constraints—mixed-age transfers, unblinded scoring, pooling dead with paralyzed worms, and treating worms sharing a plate as independent observations ([Lazic, 2010](https://pubmed.ncbi.nlm.nih.gov/20074371/))—that my new **54-plate** Genspace study corrects.

In humans, the gut absorbs ~70% of a swallowed resveratrol dose, but the gut and liver rapidly chemically tag and flush it out, leaving `<5 ng/mL` unchanged parent drug in plasma ([Walle et al., 2004](https://pubmed.ncbi.nlm.nih.gov/15333514/)). Separately, an underpowered [52-week Phase 2 trial](https://pmc.ncbi.nlm.nih.gov/articles/PMC4626244/) in Alzheimer's patients detected central metabolites, found no cognitive benefit, and saw greater brain volume loss. Those studies do not prove fast breakdown alone caused the trial to miss, and worms lack a human liver and blood-brain barrier, so worm tests cannot prove human cures. Still, resveratrol's rapid metabolism motivates my goal: find existing drugs with different chemical backbones that act like resveratrol inside cells while lasting longer in mammals.

---

## 2. Moving Past a Single-Target Prototype

My first prototype focused on one Alzheimer's-linked enzyme (GSK3β). Filtering out inconsistent assay metadata left just **17** training compounds across three papers. Tested on **48** compounds from a published chemical series ([Bernard-Gauthier et al., 2019](https://doi.org/10.1021/acs.jmedchem.9b01030)), it failed to rank the leads (Spearman ρ = −0.046), predicting the top compound (`OCM-44`, 2.5 nM reported vs. 2,582 nM predicted) over 1,000× weaker than measured. Resveratrol also works across multiple cleanup and stress pathways ([Regitz et al., 2016](https://pubmed.ncbi.nlm.nih.gov/25851110/)), motivating PRISM's 10-target plus gene-expression architecture.

---

## 3. Catalog Cleanup, Label Hygiene, and Excluded Clues

From the [Broad Drug Repurposing Hub](https://repo-hub.broadinstitute.org/repurposing/) ([Corsello et al., 2017](https://pubmed.ncbi.nlm.nih.gov/28388612/)), I stripped attached salts and deduplicated by core parent connectivity (`inchikey14`), leaving **6,625** unique compounds (exact salts and stereochemistry are verified at reagent purchase). Similar scaffolds stayed grouped in validation folds to prevent leakage, and known worm hits (except the resveratrol reference anchor) were excluded from target and expression-fallback training sets beforehand so PRISM never trained on worm paralysis outcomes.

Two tested clues received **0% weight** in the joint score:
- **Predicted whole-worm accumulation (`Axis C`):** Trained on 480 HPLC-measured compounds from [Burns et al. (2010)](https://pubmed.ncbi.nlm.nih.gov/20512140/). Entering a worm does not imply Aβ protection, and predictions for resveratrol and my three nominees fell in a narrow `0.104–0.173` band (though without measuring internal worm drug levels, a negative wet-lab result cannot distinguish inactive biology from poor cuticular uptake).
- **3D molecular shape similarity:** Showed weak concordance with gene-expression responses and pulled toward resveratrol look-alikes.

---

## 4. Narrowing 6,625 Compounds to 3 Lab Nominees

Five deterministic filters and one selection rule narrowed the catalog to three untested lab candidates:

| Stage | Retained | Deterministic Rule |
| --- | ---: | --- |
| 1. Full catalog | 6,625 | Unique desalted parent connectivity keys (`inchikey14`) |
| 2. Assay-compatible | 2,986 | Removes annotated worm paralyzers/anesthetics, OP50-killing antibiotics, and Brenk/reactive alerts |
| 3. Zero-DMSO stock | 317 | Recorded ≥100 mM water or ethanol solubility (`711` stock flags intersected with Stage 2). Avoids DMSO, which delays worm Aβ paralysis on its own at 1–2% ([Sadananda et al., 2021](https://pubmed.ncbi.nlm.nih.gov/34733055/)) |
| 4. Novel chemistry | 289 | `0` phenolic OH groups, 2D Morgan Tanimoto `< 0.20` to resveratrol, and non-stilbene Murcko scaffold |
| 5. Score cutoffs | 30 | Mechanism `A ≥ 0.55` and Exposure `B ≥ 0.62` (`28` of `196` measured L1000 vs. `2` of `93` unprofiled) |
| 6. Untested nominees | 3 | Set aside `#1` **memantine** (`0.7736`, `#15` overall)—already used as a 10 mM reference comparator in CL4176 worms ([Xin et al., 2013](https://pubmed.ncbi.nlm.nih.gov/23675513/), 100× my 100 µM dose)—leaving `#2`, `#3`, and `#4` from three distinct drug classes |

| Compound & Role | Catalog Rank | Mechanism (`A`) | Exposure (`B`) | Joint `√(AB)` | Key Driver & Caveat |
| --- | ---: | ---: | ---: | ---: | --- |
| **Resveratrol** *(Positive Reference)* | 2,163 | `0.9117` | `0.2542` | `0.4814` | Top Mechanism; penalized for 3 phenolic OH groups and liver-injury risk (`0.4212 × 0.6035`). |
| **Memantine** *(Shortlist #1, Set Aside)* | 15 | `0.7156` | `0.8362` | `0.7736` | Published 10 mM CL4176 comparator (100× planned dose); Tanimoto to resveratrol `0.027`. |
| **Vernakalant** *(Nominee #1)* | 16 | `0.7095` | `0.8431` | `0.7734` | Balanced Mechanism and top Exposure. Caveat: approved only intravenously in Europe and blocks `Na⁺/K⁺` channels, so any paralysis drop requires wild-type N2 motility testing. |
| **Ramelteon** *(Nominee #2)* | 19 | `0.7073` | `0.8333` | `0.7677` | Strongest gene match (`z = +13.89`) and high Exposure. Caveat: ≥84% GI absorption but `1.8%` unchanged oral parent in blood due to CYP1A2 conversion to active CNS metabolite M-II; clinically selective for MT1/MT2 over NQO2. |
| **Cutamesine** *(Nominee #3)* | 21 | `0.8533` | `0.6875` | `0.7659` | Highest Mechanism among nominees (oral Phase 2 sigma-1 receptor chaperone agonist); Exposure takes an 18% predicted hERG discount (`× 0.82`). |
| **Levobunolol** *(Gate-2 Comparator)* | 5,161 | `0.0781` | `0.8851` | `0.2629` | High predicted Exposure, near-zero Mechanism (ophthalmic β-blocker; worms lack β-adrenergic receptors). Tests whether generic predicted exposure alone shifts paralysis. |

### How Mechanism (`A`) and Exposure (`B`) Work

- **Mechanism (`A`):** Combines 10 LightGBM structure classifiers trained on [PubChem BioAssay](https://pubchem.ncbi.nlm.nih.gov/docs/bioassays) plus curated paper/patent SAR (seven targets conserved or functionally analogous in worms; three human-only, with BACE1 weighted minimally at `0.15`) organized into three modules—**Energy & Cleanup (44%)**, **Stress Defense (38%)**, and **Protein Regulation (18%)**. Taking only the single strongest signal per module prevents double-counting a single pathway; a cross-module bonus rewards multi-pathway compounds, while broad-hit penalties discourage non-selective "sticky" drugs ([Bain et al., 2007](https://pubmed.ncbi.nlm.nih.gov/17850214/)). Ranking that synergy across all 6,625 compounds gives **Target Rank (`R`)**. In parallel, **Gene Match (`L`)** compares each compound against 33 neural/muscle resveratrol profiles across 33,608 [SigCom LINCS](https://maayanlab.cloud/sigcom-lincs/) consensus signatures (`3,467` direct matches, `52.3%`; `3,158` unprofiled compounds use a shrunk structure fallback `× 0.0299`, and zeroing all fallbacks leaves the 30-compound shortlist identical). Fusing via **noisy-OR**, `A = 1 − (1 − 0.76R)(1 − 0.65L)`, acts like filling what is left in a glass—strong targets fill up to 76%, and strong gene concordance fills up to 65% of the remaining headroom (ceiling `0.9160`), avoiding a 50/50 average that would automatically trap unprofiled compounds below `0.55`.
- **Exposure (`B`):** Sums eight `[0, 1]` delivery traits—phenolic Phase II resistance (`22%`, identically `1.00` across all 5,865 zero-phenol discovery drugs), oral bioavailability (`16%`), brain penetration (`14%`, blending calibrated BBB and `logBB`), Caco-2 permeability (`13%`), HLM liver stability (`12%`), gut absorption (`10%`), adapted CNS MPO (`8%`), and MDR1-MDCK efflux (`5%`)—using [Therapeutics Data Commons](https://tdcommons.ai/), [OpenADMET ExpansionRx](https://huggingface.co/datasets/openadmet/openadmet-expansionrx-challenge-train-data), [B3DB](https://github.com/theochem/B3DB), and [Biogen](https://github.com/molecularinformatics/Computational-ADME) datasets, then multiplies by DILI, hERG (`× 0.82` above `0.85`), and PAINS/reactivity (`× 0.25`) adjustments. Exposure `B` is a relative mammalian score, not human `%F` or worm uptake.
- **Joint Score:** `round(sqrt(A × B), 4)` penalizes one-sided compounds like quercetin (`0.2054`) or levobunolol (`0.2629`).
- **Sensitivity safeguard:** Across all 289 eligible compounds, sweeping the axis exponent `α ∈ [0.35, 0.60]`, raising the gene saturation divisor `D ∈ {10, 12, 15}`, replacing the `0.65` DILI and `0.85` hERG cliffs with continuous ramps, or zeroing all unprofiled L1000 estimates keeps **vernakalant, ramelteon, and cutamesine** as the exact top three nominees every time ([interactive sensitivity audit](https://sadiehertzig.github.io/prism-demo/#sensitivity)).

---

## 5. What Retrospective Literature Checks Show—and Don't Show

Applying only the Stage 4 chemistry rules defines a **5,865**-compound discovery benchmark containing **11** published worm Aβ positives (heterogeneous strains, doses, and timing; none using my post-onset Day-7 protocol; most other compounds are unlabeled rather than confirmed negatives):

| Ranking | Hits in Top 1% (`59`) | Hits in Top 5% (`293`) | AUROC (95% CI) | Average Precision |
| --- | ---: | ---: | ---: | ---: |
| **Combined (`√(AB)`)** | 1 | **4** (`7.28×`, CI `1.82×–12.74×`) | `0.6262` (`0.3998–0.8375`) | `0.0118` |
| **Exposure (`B`)** | 1 | 3 (`5.46×`) | **`0.7647`** (`0.6093–0.8842`) | `0.0983` |
| **Mechanism (`A`)** | 0 | 1 (`1.82×`) | `0.5389` (`0.3264–0.7410`) | `0.0029` |

- **Top-5% enrichment:** Combined recovered **4 of 11** hits in the top 293 (memantine, cholecalciferol, metformin, lycopene)—**7.28×** random expectation (`0.55` expected; **3 of 10** vs. **2 of 10** without memantine).
- **Why Exposure beat Combined on whole-list AUROC (`0.7647` vs. `0.6262`, paired 95% CI `−0.0831` to `+0.3936`):**
  1. **Indirect organismal pathways:** Adding Mechanism lifted 6 hits but dropped **nicotine**, **betaine**, and **caffeine** by `>3,500` places. Betaine acts through CBS (absent from PRISM's 10 targets; [Leiteritz et al., 2018](https://pubmed.ncbi.nlm.nih.gov/30065790/)), while nicotine and caffeine activate worm `skn-1` indirectly ([Lu et al., 2021](https://pubmed.ncbi.nlm.nih.gov/34274434/); [Dostal et al., 2010](https://pubmed.ncbi.nlm.nih.gov/20805557/)) rather than as direct human Nrf2 agonists, scoring below median on `Nrf2` and negative on human cell-line L1000 (`L = 0`).
  2. **Marketed-drug literature bias:** **10 of 11** published hits (**90.9%**) are clinically launched drugs versus **35.1%** (`2,060 / 5,865`) of the cohort. Simply tying all launched drugs first scores `0.7795` AUROC—and Exposure still led within launched drugs (`0.7435` vs. `0.5852`). Because **174** exploratory comparisons were audited (`24` reproduced in the explorer), retrospective checks cannot settle whether Mechanism beats Exposure alone.

---

## 6. How the Pre-Registered Blinded Experiment Decides

In the blinded **54-plate** CL2006 trial at Genspace (`3` staggered L4-synchronized batches × `3` replicate plates of `30` worms × `6` coded arms = `9` plates/arm, *N* = **1,620** worms; `100 µM` drug in uniform `0.2% water + 0.1% ethanol`, `0% DMSO`, initiated after ≥50% paralysis onset and scored blindly on Day 7):

- The **replicate plate** is the primary experimental unit (correcting the May 2026 pilot's pseudoreplication).
- Dead worms are pooled with paralyzed worms in the primary endpoint (and dead/missing counts are logged separately for mortality QC and Manski missing-worm bounds).
- With Holm–Bonferroni correction across the three nominees (`α = 0.05`, two-sided), a candidate validates only if it lowers Day-7 paralysis-plus-mortality relative to **both** matched solvent vehicle (Gate 1) and `100 µM` **levobunolol** (Gate 2), alongside valid vehicle and resveratrol controls.
- Any paralysis reduction on **vernakalant** requires follow-up wild-type N2 motility testing to separate Aβ proteostasis rescue from `Na⁺/K⁺` channel excitability effects.

---

## Verify Offline & Rebuild

This repository contains the standalone interactive explorer (`index.html`, built from `src/*`) and offline verification scripts for the frozen PRISM v0.6.6 snapshot. The Python ML training, screening, and prospective trial evaluation code lives in [`sadiehertzig/prism-pipeline`](https://github.com/sadiehertzig/prism-pipeline). Detailed worked-example arithmetic, SHA-256 digests, and tie-handling notes are in [`AUDIT.md`](AUDIT.md).

Run offline verification (Node.js 18+ and Python 3 with NumPy):

```sh
node scripts/verify.js
python3 scripts/verify_intervals.py
```

Rebuild `index.html` from `src/*` while preserving the pinned v0.6.6 model snapshot and explanatory input digests verbatim:

```sh
python3 scripts/build.py --from-snapshot index.html
```
