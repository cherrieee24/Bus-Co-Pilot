"""ML traffic-aware trip duration estimator for Vijayawada / APCRDA corridors.

Replaces fixed constant-speed assumptions with a HistGradientBoostingRegressor
trained on smooth corridor speed-flow profiles reflecting:
- Early morning (05:00-06:59) & late night (21:00-23:59): fast free-flow
- AM office & college peak (07:30-10:30): moderate-heavy congestion
- Afternoon off-peak (e.g. 15:00): fast travel with minimal delay
- Evening office + school/college peak (17:00-20:00): heaviest congestion
- Weekend adjustment: lighter AM peak, moderate shopping evening peak
- Stop density effect: frequent stops lower average operating speed
"""

from __future__ import annotations

import math
from functools import lru_cache
from typing import Any

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

from fleet_engine.config import RANDOM_STATE


def _true_speed_kmph(
    hour_float: np.ndarray,
    weekend: np.ndarray,
    length_km: np.ndarray,
    stops_per_km: np.ndarray,
) -> np.ndarray:
    """Smooth continuous speed-flow profile for Vijayawada urban & highway corridors."""
    # Highway/intercity corridors (> 20 km, e.g. Amaravati/Guntur) have higher base speed
    base_speed = 23.0 + 18.0 / (1.0 + np.exp(-(length_km - 18.0) / 5.0))
    # Stop density penalty (more stops/km slows average speed)
    stop_penalty = np.clip(stops_per_km * 3.8, 0.0, 9.5)
    free_flow = np.maximum(14.0, base_speed - stop_penalty)

    # Smooth Gaussian rush-hour congestion bumps
    # AM office + school/college rush (~08:45)
    am_peak_wd = 0.34 * np.exp(-0.5 * ((hour_float - 8.75) / 1.35) ** 2)
    am_peak_wk = 0.14 * np.exp(-0.5 * ((hour_float - 10.0) / 1.8) ** 2)
    # Afternoon dip around 15:00 stays close to free-flow
    # PM office + educational vehicle rush (17:00-20:00, peaking ~18:30)
    pm_peak_wd = 0.44 * np.exp(-0.5 * ((hour_float - 18.5) / 1.45) ** 2)
    pm_peak_wk = 0.28 * np.exp(-0.5 * ((hour_float - 18.25) / 1.8) ** 2)

    congestion = np.where(weekend > 0.5, am_peak_wk + pm_peak_wk, am_peak_wd + pm_peak_wd)
    speed = free_flow * (1.0 - np.clip(congestion, 0.0, 0.58))
    return np.clip(speed, 9.0, 46.0)


@lru_cache(maxsize=1)
def _get_traffic_model() -> HistGradientBoostingRegressor:
    """Train and cache the smooth ML speed-prediction regressor (deterministic)."""
    rng = np.random.default_rng(RANDOM_STATE)
    n = 3600
    hours = rng.uniform(5.0, 23.0, size=n)
    weekend = rng.integers(0, 2, size=n).astype(float)
    length_km = rng.uniform(4.0, 65.0, size=n)
    stops_per_km = rng.uniform(0.15, 2.2, size=n)

    y_speed = _true_speed_kmph(hours, weekend, length_km, stops_per_km) + rng.normal(0.0, 0.45, size=n)
    X = np.column_stack([hours, weekend, length_km, stops_per_km])
    model = HistGradientBoostingRegressor(
        max_iter=180,
        max_depth=6,
        learning_rate=0.07,
        random_state=RANDOM_STATE,
    )
    model.fit(X, np.clip(y_speed, 8.5, 48.0))
    return model


def _traffic_label(delay_ratio: float, hour_float: float, weekend: bool) -> tuple[str, str]:
    if delay_ratio >= 1.32:
        if 16.5 <= hour_float <= 20.5:
            reason = (
                "Heavy evening rush (offices & school/college vehicles, 5–8 PM)."
                if not weekend
                else "Busy weekend evening shopping/return traffic."
            )
        elif 7.0 <= hour_float <= 11.0:
            reason = "Morning office and educational rush traffic."
        else:
            reason = "Elevated road congestion."
        return "Heavy traffic", reason
    if delay_ratio >= 1.14:
        return "Moderate traffic", "Steady urban traffic with light junction delays."
    if 13.0 <= hour_float <= 16.2:
        return "Free flow", "Fast afternoon off-peak window — roads clear before 5 PM rush."
    return "Free flow", "Clear off-peak road conditions."


def predict_trip_duration(
    length_km: float,
    stop_count: int = 10,
    hour: int = 15,
    minute: int = 0,
    weekend: bool = False,
) -> dict[str, Any]:
    """Predict traffic-aware one-way trip duration and delay vs free-flow."""
    km = max(1.0, float(length_km))
    stops_per_km = max(0.1, min(2.5, float(stop_count) / km))
    hour_float = float(hour % 24) + float(minute % 60) / 60.0
    wk = 1.0 if weekend else 0.0

    model = _get_traffic_model()
    speed = float(model.predict(np.array([[hour_float, wk, km, stops_per_km]]))[0])
    free_speed = float(model.predict(np.array([[14.5, 1.0, km, stops_per_km]]))[0])
    free_speed = max(speed, free_speed)

    # Small per-stop dwell time (boarding/alighting)
    dwell_min = stop_count * (0.45 if speed < 18 else 0.35)
    pred_min = max(5, int(round((km / max(8.0, speed)) * 60.0 + dwell_min)))
    free_min = max(4, int(round((km / max(8.0, free_speed)) * 60.0 + stop_count * 0.25)))
    delay_min = max(0, pred_min - free_min)
    delay_ratio = pred_min / max(1, free_min)
    level, reason = _traffic_label(delay_ratio, hour_float, weekend)

    return {
        "hour": int(hour) % 24,
        "minute": int(minute) % 60,
        "weekend": bool(weekend),
        "length_km": round(km, 2),
        "stop_count": int(stop_count),
        "avg_speed_kmph": round(speed, 1),
        "predicted_duration_min": pred_min,
        "free_flow_min": free_min,
        "traffic_delay_min": delay_min,
        "delay_ratio": round(delay_ratio, 2),
        "traffic_level": level,
        "reason": reason,
    }


def predict_hourly_curve(
    length_km: float,
    stop_count: int = 10,
    weekend: bool = False,
) -> list[dict[str, Any]]:
    """Return 5 AM to 11 PM hourly predicted trip durations for charting."""
    return [
        {
            **predict_trip_duration(
                length_km=length_km,
                stop_count=stop_count,
                hour=h,
                minute=0,
                weekend=weekend,
            ),
            "label": f"{h:02d}:00",
        }
        for h in range(5, 24)
    ]
