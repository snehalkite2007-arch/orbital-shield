import json
from datetime import datetime, timezone, timedelta
import httpx
from sqlalchemy.orm import Session
from .models import TleCache

CELESTRAK_GP_URL = "https://celestrak.org/NORAD/elements/gp.php"
TTL = timedelta(hours=2)

SNAPSHOT_FALLBACK = {
    "stations": [
        {"OBJECT_NAME": "ISS (ZARYA)", "NORAD_CAT_ID": 25544, "EPOCH": "2026-12-18T00:00:00"}
    ]
}

async def get_tle_group(db: Session, group: str, force_refresh: bool = False) -> dict:
    group = group.strip().lower()
    now = datetime.now(timezone.utc)
    row = db.query(TleCache).filter(TleCache.group_name == group).first()

    if row and not force_refresh:
        fetched_at = row.fetched_at.replace(tzinfo=timezone.utc) if row.fetched_at.tzinfo is None else row.fetched_at
        if now - fetched_at < TTL:
            return {
                "group": group,
                "source": "CACHED",
                "fetched_at": fetched_at.isoformat(),
                "age_seconds": int((now - fetched_at).total_seconds()),
                "records": json.loads(row.payload_json),
            }

    headers = {"User-Agent": "OrbitalShield/1.0 (student-ssa-proxy; contact@example.edu)"}
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(CELESTRAK_GP_URL, params={"GROUP": group, "FORMAT": "JSON"}, headers=headers)
            resp.raise_for_status()
            records = resp.json()

        payload_text = json.dumps(records)
        if row:
            row.payload_json = payload_text
            row.source = "LIVE"
            row.fetched_at = now
        else:
            row = TleCache(group_name=group, payload_json=payload_text, source="LIVE", fetched_at=now)
            db.add(row)
        db.commit()

        return {
            "group": group,
            "source": "LIVE",
            "fetched_at": now.isoformat(),
            "age_seconds": 0,
            "records": records,
        }
    except Exception:
        if row:
            fetched_at = row.fetched_at.replace(tzinfo=timezone.utc) if row.fetched_at.tzinfo is None else row.fetched_at
            return {
                "group": group,
                "source": "STALE_CACHE",
                "fetched_at": fetched_at.isoformat(),
                "age_seconds": int((now - fetched_at).total_seconds()),
                "records": json.loads(row.payload_json),
            }
        records = SNAPSHOT_FALLBACK.get(group, [])
        return {
            "group": group,
            "source": "FALLBACK_SNAPSHOT",
            "fetched_at": now.isoformat(),
            "age_seconds": None,
            "records": records,
        }
