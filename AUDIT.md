# PRISM v0.6.6 · Technical Verification & Audit Notes

This document records the exact worked-example reconstructions, tie-handling bounds, perturbation invariants, and cryptographic digests verified offline by [`scripts/verify.js`](scripts/verify.js) and [`scripts/verify_intervals.py`](scripts/verify_intervals.py). For the plain-language project overview, see [`README.md`](README.md). For the Python ML training, screening, and trial-evaluation source code, see [`sadiehertzig/prism-pipeline`](https://github.com/sadiehertzig/prism-pipeline).

## Pinned Artifacts & Digests

- **Frozen model version:** PRISM v0.6.6 (pipeline revision `28987e2cf1ffc605b1ea0f661a4a9c2ac1d25cfe`)
- **Master 6,625-compound catalog CSV SHA-256:** `8827f846d6d48a954e19b6bc1d3924163d6d344684d3a4af2f0953776825f2b8`
- **Embedded viewer snapshot (`id="snapshot"`) JSON SHA-256:**
  - Raw embedded JSON: `956b558bb4d49eb25ce16101d5b294ef27c1f440c7e201634fdaf3bf014d297a`
  - Canonical `JSON.stringify(data)`: `40ebf7326fc0730136d27ab069dd2ac00f73399c21e69546f2fe1bc498c387be`
- **Embedded explanatory inputs (`id="score-inputs"`) JSON SHA-256:**
  - Raw embedded JSON: `e45c3b0bd0f75a8ccc8777b9f6df1c61fe1ffee8cc9161b99def398e71da9759`
  - Canonical `JSON.stringify(inputs)`: `d00028f02007add90b999f90864e171267a4825fbd939eed455a6b8ce82ae383`

## Worked-Example Reconstructions (All 6,625 Rows Verified)

Every row in the 6,625-compound catalog is verified offline in `scripts/verify.js` against the noisy-OR fusion equation `A = 0.76R + 0.65L − 0.494RL = 1 − (1 − 0.76R)(1 − 0.65L)` and the eight-trait Exposure `B` formula:

| Compound | Catalog rank | Synergy → positions | R (÷ 6,625) | L1000 z → L | Saved A | Pre-penalty B | Saved B | Combined `√(AB)` |
| --- | ---: | --- | --- | --- | ---: | ---: | ---: | ---: |
| Resveratrol (anchor) | 2,163 | `1.9036` → `6,518` | `0.98385` | `+11.7481` → `1.0000` | `0.9117` | `0.4212` | `0.2542` | `0.4814` |
| Memantine (10 mM ref.) | 15 | `0.3613` → `1,634–1,635` | `0.24664–0.24679` | `+10.7014` → `1.0000` | `0.7156` | `0.8701` | `0.8362` | `0.7736` |
| Vernakalant (nominee #1) | 16 | `0.7281` → `3,698–3,699` | `0.55819–0.55834` | `+7.6197` → `0.7620` | `0.7095` | `0.8607` | `0.8431` | `0.7734` |
| Ramelteon (nominee #2) | 19 | `0.3266` → `1,426` | `0.21525` | `+13.8855` → `1.0000` | `0.7073` | `0.8787` | `0.8333` | `0.7677` |
| Cutamesine (nominee #3) | 21 | `1.0356` → `5,063–5,064` | `0.76423–0.76438` | `+10.3646` → `1.0000` | `0.8533` | `0.8524` | `0.6875` | `0.7659` |
| Levobunolol (Gate-2 comp.) | 5,161 | `0.1831` → `680–681` | `0.10264–0.10279` | `−0.6528` → `0.0000` | `0.0781` | `0.8962` | `0.8851` | `0.2629` |

- In `2,306` of `6,625` rows, rounded four-decimal `Synergy` ties across adjacent catalog positions; among all `4,319` untied rows, `4,297` match `round(0.76R + 0.65L − 0.494RL, 4) == A` directly at displayed `z` and all `4,319` match within the `±0.00005` rounding of `z`.
- Five displayed DILI values (`0.650`) and twelve hERG values (`0.850`) land on strict step thresholds; every saved `B` score lies within `0.0004` of an eligible branch.
- Catalog Pearson correlation between `A` and `B` is `r = −0.271`. Within the 30-compound shortlist, Mechanism `A` contributes slightly more variance to `ln(Joint)` (`Var[0.5 ln A] = 0.00373`, `SD(A) = 0.0824`) than Exposure `B` (`Var[0.5 ln B] = 0.00220`, `SD(B) = 0.0695`), and `9` of `30` shortlist compounds saturate at `L = 1.000`.
- Of `6,625` compounds, `3,467` have direct SigCom LINCS consensus matches (`3,315` by name, `152` by Broad ID) and `3,158` use the scaffold-shrunk structure fallback (`× 0.0299`). Setting all `3,158` fallback estimates to zero leaves the 30-compound shortlist identical and shifts discovery AUROC from `0.6262` to `0.6260`.

## Pairwise AUROC Gap Breakdown (Discovery Cohort, 5,865 Compounds)

Across `11 × 5,854 = 64,394` hit-versus-unlabeled pairs, adding Mechanism `A` lifted six hits (`+5,779` wins), lowered galantamine and fluoxetine modestly (`−1,384` combined, net `+4,395` across eight hits), and demoted three hits by `>3,500` places (`−13,316.5` wins, net `−8,921.5 / 64,394 = −0.1385` AUROC; paired `95%` interval `−0.0831` to `+0.3936` for Exposure minus Combined):

| Hit | Exposure Rank | Combined Rank | Nrf2 Output (pct.) | Expression Evidence | Saved `A` |
| --- | ---: | ---: | --- | --- | ---: |
| Nicotine | 122 | 5,201 | `0.153` (~19th pct., `< median`) | Measured `−4.7790` (`L = 0`) | `0.0482` |
| Betaine | 1,127 | 5,795 | `0.024` (`Synergy = 0.0000`) | Estimated `+0.0192` (`L = 0.0019`) | `0.0053` |
| Caffeine | 695 | 4,279 | `0.153` (~19th pct., `< median`) | Measured `−6.4773` (`L = 0`) | `0.1164` |

Exposure `B`'s average precision (`0.0983`) is dominated (`0.0909`) by placing galantamine (`10–50 µM` positive in Xin et al., 2013; `z = −8.67`, `L = 0`) at Exposure rank `#1`. On the unfiltered `6,625`-compound catalog (`19` hits, `8` phenolic), counting phenolic OHs achieves `0.6731` AUROC (vs. `0.6780` for Mechanism `A`, `0.5161` for Combined, and `0.4919` for Exposure `B`).

## Verification & Rebuild Commands

```sh
# 1. Verify all 6,625 rows, Table 3 worked examples, perturbation invariants, and 24 benchmarks
node scripts/verify.js

# 2. Reproduce all 24 bootstrap AUROC intervals (2,000 draws), paired AUROC-diff CI (10,000 draws),
#    and top-5% enrichment CI (1.82x–12.74x, 10,000 draws)
python3 scripts/verify_intervals.py

# 3. Rebuild index.html offline from src/* while pinning snapshot & score-inputs SHA-256 digests
python3 scripts/build.py --from-snapshot index.html
```

To rebuild from a full local research export directory (requiring Python 3.12 and RDKit 2025.03.6 plus the eight pinned export files listed in `scripts/prepare.py` and `scripts/build.py`), run `python3 scripts/build.py ../research-inputs`, then re-run both verification scripts above.
