"""Contact sheet of upcoming Plotline days, to eyeball the difficulty curve.

Reads the JSON from scripts/export-days.ts and writes one PNG.

    python3 scripts/contact_sheet.py [in=scripts/out/days.json] [out=scripts/out/contact-sheet.png]
"""

import json
import sys
import textwrap

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

INK = "#1f2a44"
TRUTH = "#1f2a44"
BOT = "#c2410c"
GRID = "#d9e2ec"
PAPER = "#fbfaf6"
EVENT = "#7c3aed"


def main() -> None:
    src = sys.argv[1] if len(sys.argv) > 1 else "scripts/out/days.json"
    dst = sys.argv[2] if len(sys.argv) > 2 else "scripts/out/contact-sheet.png"
    with open(src) as f:
        data = json.load(f)
    days = data["days"]

    cols = 2
    rows = (len(days) + cols - 1) // cols
    fig, axes = plt.subplots(rows, cols, figsize=(16, 4.1 * rows), facecolor=PAPER)
    axes = axes.flatten()

    for ax, d in zip(axes, days):
        h = d["history"]
        n = len(h)
        xs_h = list(range(1, n + 1))
        xs_f = list(range(n + 1, n + 1 + len(d["truth"])))
        ax.set_facecolor(PAPER)
        ax.grid(True, color=GRID, linewidth=0.8)
        ax.set_axisbelow(True)
        ax.axvspan(n + 0.5, n + len(d["truth"]) + 0.5, color="#eef2f7", zorder=0)
        ax.plot(xs_h, h, color=INK, linewidth=2.2, marker="o", markersize=3.5, label="history")
        ax.plot([n] + xs_f, [h[-1]] + d["truth"], color=TRUTH, linewidth=1.8,
                linestyle="--", marker="o", markersize=3.5, label="truth (hidden)")
        ax.plot([n] + xs_f, [h[-1]] + d["bot"], color=BOT, linewidth=1.6,
                marker="s", markersize=3, label="bot (seasonal naive)")
        ev = d["event"]
        if ev["at"] is not None:
            ax.axvline(n + 1 + ev["at"], color=EVENT, linewidth=1, linestyle=":", alpha=0.8)
        ax.set_ylim(*d["domain"])
        ax.set_xlim(0.5, n + len(d["truth"]) + 0.5)
        labels = d["labels"]
        ax.set_xticks(range(1, len(labels) + 1))
        short = [lab[:3] if not lab.startswith("Week") else lab.replace("Week ", "W") for lab in labels]
        ax.set_xticklabels(short, fontsize=7)
        ax.tick_params(axis="y", labelsize=7)
        for spine in ax.spines.values():
            spine.set_color(GRID)

        head = f"{d['weekday']} {d['date']}  ·  difficulty {d['difficulty']}/7  ·  {ev['kind']}  ·  bot score {d['botScore']}"
        title = textwrap.fill(d["title"], 70)
        clue = textwrap.fill("Clue: " + d["clue"], 95)
        ax.set_title(f"{head}\n{title}", fontsize=9.5, loc="left", color=INK)
        ax.text(0.01, 0.02, clue, transform=ax.transAxes, fontsize=8, color=INK,
                va="bottom", ha="left",
                bbox=dict(facecolor="white", edgecolor=GRID, boxstyle="round,pad=0.3", alpha=0.9))
        ax.set_ylabel(d["unit"], fontsize=8, color=INK)

    for ax in axes[len(days):]:
        ax.axis("off")

    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="upper right", ncol=3, frameon=False, fontsize=10)
    fig.suptitle(f"Plotline: {len(days)} days from {data['start']}", x=0.01, ha="left",
                 fontsize=14, color=INK)
    fig.tight_layout(rect=(0, 0, 1, 0.985))
    fig.savefig(dst, dpi=110, facecolor=PAPER)
    print(f"wrote {dst}")


if __name__ == "__main__":
    main()
