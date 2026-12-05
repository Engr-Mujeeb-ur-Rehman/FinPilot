"""US NYSE trading-session calendar utilities (Decision D-03).

Computes NYSE regular market holidays (including weekend observation rules and
Good Friday) using Python's standard library so ``target_session`` skips both
weekends and exchange holidays without external API dependencies.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo

import pandas as pd

EASTERN_TZ = ZoneInfo("America/New_York")
MARKET_CLOSE_ET = time(16, 15)  # 15-minute settlement buffer after 16:00 ET close


def _observed(holiday: date) -> date:
    if holiday.weekday() == 5:  # Saturday -> Friday
        return holiday - timedelta(days=1)
    if holiday.weekday() == 6:  # Sunday -> Monday
        return holiday + timedelta(days=1)
    return holiday


def _nth_weekday(year: int, month: int, weekday: int, n: int) -> date:
    first = date(year, month, 1)
    offset = (weekday - first.weekday()) % 7
    return first + timedelta(days=offset + 7 * (n - 1))


def _last_weekday(year: int, month: int, weekday: int) -> date:
    if month == 12:
        last = date(year, 12, 31)
    else:
        last = date(year, month + 1, 1) - timedelta(days=1)
    offset = (last.weekday() - weekday) % 7
    return last - timedelta(days=offset)


def _easter_sunday(year: int) -> date:
    """Anonymous Gregorian algorithm for Easter Sunday."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l_val = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l_val) // 451
    month, day = divmod(h + l_val - 7 * m + 114, 31)
    return date(year, month, day + 1)


@lru_cache(maxsize=32)
def nyse_holidays(year: int) -> frozenset[date]:
    holidays: set[date] = {
        _observed(date(year, 1, 1)),                # New Year's Day
        _nth_weekday(year, 1, 0, 3),                # Martin Luther King Jr. Day (3rd Mon Jan)
        _nth_weekday(year, 2, 0, 3),                # Presidents' Day (3rd Mon Feb)
        _easter_sunday(year) - timedelta(days=2),   # Good Friday
        _last_weekday(year, 5, 0),                  # Memorial Day (Last Mon May)
        _observed(date(year, 7, 4)),                # Independence Day
        _nth_weekday(year, 9, 0, 1),                # Labor Day (1st Mon Sep)
        _nth_weekday(year, 11, 3, 4),               # Thanksgiving Day (4th Thu Nov)
        _observed(date(year, 12, 25)),              # Christmas Day
    }
    if year >= 2022:
        holidays.add(_observed(date(year, 6, 19)))  # Juneteenth National Independence Day
    # Check if next year's Jan 1 is observed on Dec 31 of `year`
    next_ny = _observed(date(year + 1, 1, 1))
    if next_ny.year == year:
        holidays.add(next_ny)
    return frozenset(holidays)


def is_trading_day(d: date) -> bool:
    if d.weekday() >= 5:
        return False
    return d not in nyse_holidays(d.year)


def next_trading_session(as_of_session: str | date) -> str:
    """Return the next valid NYSE trading session (``YYYY-MM-DD``) after ``as_of_session``."""
    current = (
        date.fromisoformat(as_of_session)
        if isinstance(as_of_session, str)
        else as_of_session
    )
    candidate = current + timedelta(days=1)
    while not is_trading_day(candidate):
        candidate += timedelta(days=1)
    return candidate.isoformat()


def filter_completed_bars(df: pd.DataFrame, now_utc: datetime | None = None) -> pd.DataFrame:
    """Drop an unfinished current-day bar if the US regular session has not closed yet."""
    if df.empty:
        return df
    ref_et = (now_utc or datetime.now(EASTERN_TZ)).astimezone(EASTERN_TZ)
    last_ts = pd.Timestamp(df.index[-1])
    last_date = last_ts.date()
    if last_date > ref_et.date():
        return df.iloc[:-1]
    if last_date == ref_et.date() and ref_et.timetz().replace(tzinfo=None) < MARKET_CLOSE_ET:
        return df.iloc[:-1]
    return df
