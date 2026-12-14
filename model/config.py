"""Central configuration and path resolution for the Erzincan PM10 pipeline.

All filesystem paths are resolved strictly relative to REPO_ROOT.
"""

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = REPO_ROOT / "model"
DATA_DIR = MODEL_DIR / "data"
ARTIFACTS_DIR = MODEL_DIR / "artifacts"
PROD_MODELS_DIR = ARTIFACTS_DIR / "models_production"
WEB_DATA_DIR = REPO_ROOT / "web" / "data"

# Raw and aligned dataset paths (all inside gitignored model/data/)
SIM_HOURLY_PATH = DATA_DIR / "sim_erzincan_hourly.parquet"
STATIONS_META_PATH = DATA_DIR / "stations_metadata.json"
ERA5_HOURLY_PATH = DATA_DIR / "open_meteo_era5_hourly_2023_2026.parquet"
HIST_FORECAST_PATH = DATA_DIR / "open_meteo_hist_forecast_hourly.parquet"
CAMS_HOURLY_PATH = DATA_DIR / "open_meteo_cams_hourly.parquet"
PREV_RUNS_PATH = DATA_DIR / "open_meteo_previous_runs_hourly.parquet"
ALIGNED_HOURLY_PATH = DATA_DIR / "erzincan_aq_aligned_hourly.parquet"

# Backtest and model artifact paths (all inside gitignored model/artifacts/)
GECE_YARISI_PREDS_PATH = ARTIFACTS_DIR / "daily_backtest_gece_yarisi.parquet"
GECE_YARISI_METRICS_PATH = ARTIFACTS_DIR / "backtest_metrics_gece_yarisi.json"
GECE_YARISI_REPLAY_PATH = ARTIFACTS_DIR / "replay_2024_12_gece_yarisi.json"

SAAT_1600_PREDS_PATH = ARTIFACTS_DIR / "daily_backtest_1600.parquet"
SAAT_1600_METRICS_PATH = ARTIFACTS_DIR / "backtest_metrics_1600.json"
SAAT_1600_REPLAY_PATH = ARTIFACTS_DIR / "replay_2024_12_1600.json"
SAAT_1600_EVAL_PATH = ARTIFACTS_DIR / "decision_eval_1600.json"
SAAT_1600_OOF_PATH = ARTIFACTS_DIR / "oof_1600_2024_2026.parquet"

HOURLY_PREDS_PATH = ARTIFACTS_DIR / "hourly_backtest_2025_2026.parquet"

# Schema & temporal standards
SCHEMA_VERSION = "1.0.0"
TIMEZONE = "Europe/Istanbul"
TZ_OFFSET = "+03:00"

# Regulatory and evaluation thresholds
THRESHOLD_PM10 = 50.0
ANNUAL_ALLOWED_EXCEEDANCES = 35
MIN_VALID_HOURS = 18
ALARM_PROB_THRESHOLD = 0.50
TARGET_COVERAGE = 0.80

# Modeling constants
HORIZONS_DAYS = [1, 2, 3]
HORIZONS_HOURS = [24, 48, 72]
DEFAULT_START_DATE = "2023-01-01"
DEFAULT_END_DATE = "2026-12-14"
TEST_START = "2025-01-01"
TEST_END = "2026-12-13"
CUTOFF_STR = "2026-12-13 23:00:00"
PURE_PREV_START = "2024-01-22"
PURE_PREV_1600_START = "2024-01-23"

# Open-Meteo grid coordinate for Erzincan center
OPEN_METEO_LAT = 39.75
OPEN_METEO_LON = 39.49

# Official CSIDB SIM station inventory & metadata (matches web/data/SEMA.md)
STATIONS_META = [
    {
        "istasyon_id": "e21efb2b-6f82-4f00-8d1e-ea94cacdcfff",
        "istasyon_kodu": "TR240141",
        "istasyon_adi": "Erzincan",
        "rol": "ana",
        "enlem": 39.7433,
        "boylam": 39.4953,
        "pm25_sensoru": False,
        "uyari": (
            "Bu istasyonda PM2.5 ve CO sensörü bulunmamaktadır; "
            "ilgili ölçüm alanları null döner."
        ),
    },
    {
        "istasyon_id": "4a5df435-f064-4031-b824-61c84f4aa309",
        "istasyon_kodu": "TR240231",
        "istasyon_adi": "Erzincan - Trafik",
        "rol": "ikincil",
        "enlem": 39.7465,
        "boylam": 39.4970,
        "pm25_sensoru": True,
        "uyari": (
            "İkincil istasyon: 2024'ten itibaren bu noktada yerel bir iri toz artışı "
            "(PM10 - PM2.5 farkında yükselme) gözlenmektedir; şehir geneli için ana ölçüt "
            "Erzincan istasyonudur. Bu istasyonda O3 sensörü bulunmamaktadır."
        ),
    },
]

STATION_META_BY_NAME = {s["istasyon_adi"]: s for s in STATIONS_META}
STATION_ID_TO_NAME = {s["istasyon_id"]: s["istasyon_adi"] for s in STATIONS_META}
STATIONS = [s["istasyon_adi"] for s in STATIONS_META]
STATION_SLUGS = {"Erzincan": "erzincan", "Erzincan - Trafik": "erzincan_trafik"}

SIM_PARAMS = ["PM10", "PM25", "SO2", "CO", "NO2", "NOX", "NO", "O3"]

BASE_9_WEATHER_VARS = [
    "temperature_2m",
    "relative_humidity_2m",
    "dew_point_2m",
    "precipitation",
    "surface_pressure",
    "cloud_cover",
    "wind_speed_10m",
    "wind_direction_10m",
    "shortwave_radiation",
]

PREV_RUNS_BASE_VARS = [
    "temperature_2m",
    "relative_humidity_2m",
    "dew_point_2m",
    "precipitation",
    "surface_pressure",
    "cloud_cover",
    "wind_speed_10m",
    "wind_direction_10m",
    "boundary_layer_height",
    "shortwave_radiation",
]


def ensure_dirs(data_dir: Path = DATA_DIR, artifacts_dir: Path = ARTIFACTS_DIR) -> None:
    """Create local data and artifact directories if they do not exist."""
    data_dir.mkdir(parents=True, exist_ok=True)
    artifacts_dir.mkdir(parents=True, exist_ok=True)
    (artifacts_dir / "models_production").mkdir(parents=True, exist_ok=True)
