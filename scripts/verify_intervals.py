"""Reproduce the published confidence intervals from index.html with NumPy."""
import json
from pathlib import Path

import numpy as np


def interval(values, rng, draws):
    indices = rng.integers(len(values), size=(draws, len(values)))
    samples = values[indices].mean(axis=1)
    return [round(float(x), 4) for x in np.quantile(samples, [.025, .975])]


def verify():
    if not __debug__:
        raise RuntimeError("Run without -O to retain assertions.")
    page = (Path(__file__).resolve().parents[1] / "index.html").read_text(encoding="utf-8")
    data = json.loads(page.split('id="snapshot">', 1)[1].split("</script>", 1)[0])
    rows = data["rows"]
    groups = {
        "all": rows,
        "disc": [x for x in rows if x[5]],
        "other": [x for x in rows if x[1] != "LUKBXSAWLPMMSZ"],
        "measured": [x for x in rows if x[5] and x[8]],
        "launched": [x for x in rows if x[5] and x[16]],
    }
    count = 0
    effects = {}
    for group, items in groups.items():
        n = len(items)
        labels = np.array([x[10] for x in items])
        rng = np.random.default_rng(2026)
        # The frozen evaluation sampled 500 complete data sets for two other
        # statistics before the AUROC draws. Keep its exact generator position.
        for _ in range(500):
            rng.integers(n, size=n)
        state = rng.bit_generator.state
        for method, checks in data["checks"][group].items():
            column = {"a": 2, "b": 3, "j": 4, "m": 16, "p": 13}[method]
            scores = np.array([x[column] for x in items], dtype=float)
            pos = scores[labels, None]
            bg = scores[~labels]
            wins = (pos > bg).mean(axis=1) + .5 * (pos == bg).mean(axis=1)
            assert round(float(wins.mean()), 4) == checks[6]
            rng.bit_generator.state = state
            ci = interval(wins, rng, 2000)
            assert ci == checks[8:10], (group, method, ci, checks[8:10])
            count += 1
            if group == "disc":
                effects[method] = wins
    diff = effects["j"] - effects["b"]
    paired = data["paired"]
    assert round(float(diff.mean()), 4) == paired["auroc_diff"]
    assert interval(diff, np.random.default_rng(2026), 10000) == paired["ci95"]
    disc_ranked = sorted(groups["disc"], key=lambda x: (-x[4], x[1]))
    k5 = round(.05 * len(disc_ranked))
    top5_flags = np.array([1.0 if idx < k5 else 0.0 for idx, x in enumerate(disc_ranked) if x[10]])
    expected_top5_rate = k5 / len(disc_ranked)
    enr_ci = [round(x, 2) for x in interval(top5_flags / expected_top5_rate, np.random.default_rng(2026), 10000)]
    assert enr_ci == [1.82, 12.74], enr_ci
    assert count == 24
    print("Verified 24 AUROCs, all 24 intervals, paired AUROC-difference interval and top-5% enrichment interval.")


if __name__ == "__main__":
    verify()
