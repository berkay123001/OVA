"""Single-command end-to-end runner for the Erzincan PM10 Early Warning pipeline.

Usage:
    python model/run_pipeline.py
    python model/run_pipeline.py --skip-download
    python model/run_pipeline.py --skip-download --export-dir model/artifacts/smoke_web
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    ALIGNED_HOURLY_PATH,
    ARTIFACTS_DIR,
    DATA_DIR,
    DEFAULT_END_DATE,
    DEFAULT_START_DATE,
    GECE_YARISI_PREDS_PATH,
    PREV_RUNS_PATH,
    SIM_HOURLY_PATH,
    WEB_DATA_DIR,
    ensure_dirs,
)
from model.download import build_aligned_hourly_table, download_all
from model.export_web import export_all
from model.train_backtest import run_1600_backtest, run_midnight_backtest


def main() -> None:
    parser = argparse.ArgumentParser(
        description="End-to-end Erzincan PM10 pipeline: download -> align -> train/backtest -> export JSON."
    )
    parser.add_argument(
        "--skip-download",
        action="store_true",
        help="Reuse cached local parquet files in model/data/ instead of querying remote APIs.",
    )
    parser.add_argument("--start-date", default=DEFAULT_START_DATE, help="Download start date (YYYY-MM-DD).")
    parser.add_argument("--end-date", default=DEFAULT_END_DATE, help="Download end date (YYYY-MM-DD).")
    parser.add_argument(
        "--with-hourly",
        action="store_true",
        help="Also run Track 2 hourly and 24h-rolling walk-forward backtests (midnight runner).",
    )
    parser.add_argument(
        "--rebuild-midnight",
        action="store_true",
        help="Re-run midnight (gece_yarisi) reference backtest even if cached artifacts exist.",
    )
    parser.add_argument(
        "--export-dir",
        type=Path,
        default=WEB_DATA_DIR,
        help="Destination directory for the 6 exported JSON files (default: web/data).",
    )
    parser.add_argument("--skip-export", action="store_true", help="Skip JSON export stage.")
    parser.add_argument("--n-jobs", type=int, default=None, help="Parallel worker count.")
    args = parser.parse_args()

    t0 = time.time()
    ensure_dirs(data_dir=DATA_DIR, artifacts_dir=ARTIFACTS_DIR)

    # Stage 1: Download / verify cached parquets & alignment
    if args.skip_download:
        required = [SIM_HOURLY_PATH, PREV_RUNS_PATH]
        missing = [p.name for p in required if not p.exists()]
        if missing:
            raise FileNotFoundError(
                f"--skip-download requested, but missing cached files in {DATA_DIR}: {missing}"
            )
        if not ALIGNED_HOURLY_PATH.exists():
            print("[Stage 1/3] Aligned hourly table missing; building from cached downloads...", flush=True)
            build_aligned_hourly_table(DATA_DIR)
        else:
            print(f"[Stage 1/3] Reusing cached local datasets in {DATA_DIR}.", flush=True)
    else:
        print(f"[Stage 1/3] Downloading remote datasets ({args.start_date} .. {args.end_date})...", flush=True)
        download_all(args.start_date, args.end_date, DATA_DIR)

    # Stage 2: Feature engineering, strict 16:00 walk-forward backtest, and production model bundles
    print("\n[Stage 2/3] Running strict 16:00 TRT feature engineering, walk-forward backtest & training...", flush=True)
    run_1600_backtest(
        data_dir=DATA_DIR,
        artifacts_dir=ARTIFACTS_DIR,
        n_jobs=args.n_jobs,
    )
    if args.rebuild_midnight or args.with_hourly or not GECE_YARISI_PREDS_PATH.exists():
        print("\n[Stage 2b/3] Running midnight (gece_yarisi) reference backtest...", flush=True)
        run_midnight_backtest(
            data_dir=DATA_DIR,
            artifacts_dir=ARTIFACTS_DIR,
            run_hourly=args.with_hourly,
            n_jobs=args.n_jobs,
        )
    else:
        print(f"\n[Stage 2b/3] Preserving existing midnight reference artifacts ({GECE_YARISI_PREDS_PATH.name}).", flush=True)

    # Stage 3: Export schema-compliant JSONs
    if not args.skip_export:
        print(f"\n[Stage 3/3] Exporting schema-compliant JSONs to {args.export_dir}...", flush=True)
        veri_durumu = "onbellek" if args.skip_download else "canli"
        export_all(
            data_dir=DATA_DIR,
            artifacts_dir=ARTIFACTS_DIR,
            out_dir=args.export_dir,
            veri_durumu=veri_durumu,
            ornek_veri=False,
        )
    else:
        print("\n[Stage 3/3] Skipped JSON export (--skip-export).", flush=True)

    print(f"\nPipeline finished cleanly in {time.time() - t0:.1f}s.", flush=True)


if __name__ == "__main__":
    main()
