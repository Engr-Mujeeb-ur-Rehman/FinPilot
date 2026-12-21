"""Local model releases. An atomic manifest is the serving source of truth."""

import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
from uuid import uuid4

import joblib

from app.db.database import get_connection, utc_now


def _write(path: Path, writer) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
    try:
        writer(temporary)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def _json(path: Path, value: dict) -> None:
    _write(path, lambda target: target.write_text(json.dumps(value, indent=2), encoding="utf-8"))


def read_release(root: Path) -> dict:
    path = root / "release.json"
    if not path.exists():
        return {"active": None, "previous": None, "history": []}
    return json.loads(path.read_text(encoding="utf-8"))


def _artifact(root: Path, model: dict) -> Path:
    name = model["artifact"]
    if not re.fullmatch(r"[a-f0-9]{32}\.joblib", name):
        raise ValueError("Invalid release artifact")
    return root / name


def serving_artifact(root: Path, legacy: Path) -> Path:
    active = read_release(root)["active"]
    return _artifact(root, active) if active else legacy


def _sha(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def save_candidate(root: Path, report: dict, bundle: dict) -> dict:
    token = uuid4().hex
    artifact = root / f"{token}.joblib"
    record = {
        **report, "id": token, "version": bundle["model_version"],
        "created_at": utc_now(), "artifact": artifact.name,
    }
    with get_connection() as connection:
        connection.execute("BEGIN IMMEDIATE")
        if any(report["holdout_start"] <= old["holdout_end"] for old in candidates(root)):
            raise ValueError("Use a holdout after all prior candidate evaluations")
        _write(artifact, lambda path: joblib.dump(bundle, path))
        record["sha256"] = _sha(artifact)
        _json(root / f"{token}.json", record)
    return record


def candidates(root: Path) -> list[dict]:
    return sorted(
        (json.loads(path.read_text(encoding="utf-8")) for path in root.glob("????????????????????????????????.json")),
        key=lambda item: item["created_at"], reverse=True,
    )


def _check_artifact(root: Path, model: dict) -> None:
    if _sha(_artifact(root, model)) != model["sha256"]:
        raise ValueError("Model artifact integrity check failed")


def change_release(root: Path, legacy: Path, *, candidate_id: str | None, reason: str) -> dict:
    if not reason.strip():
        raise ValueError("A review reason is required")
    with get_connection() as connection:
        connection.execute("BEGIN IMMEDIATE")
        release = read_release(root)
        current = release["active"]
        if candidate_id is None:
            target = release["previous"]
            if not current or not target:
                raise ValueError("No previous model is available")
            action = "rollback"
        else:
            target = next((item for item in candidates(root) if item["id"] == candidate_id), None)
            if not target or target["status"] != "candidate":
                raise ValueError("Only candidates that passed the review thresholds can be promoted")
            if any(event["to"] == target["version"] for event in release["history"]):
                raise ValueError("This candidate has already served")
            if current is None:
                # Archive the exact baseline bytes before releasing the challenger.
                baseline = joblib.load(legacy)
                archived = root / f"{uuid4().hex}.joblib"
                _write(archived, lambda path: path.write_bytes(legacy.read_bytes()))
                current = {"version": baseline["model_version"], "artifact": archived.name, "sha256": _sha(archived)}
            if target["active_version"] != current["version"]:
                raise ValueError("The candidate was evaluated against a different active model")
            action = "promote"
        _check_artifact(root, current)
        _check_artifact(root, target)
        event = {"action": action, "at": utc_now(), "from": current["version"], "to": target["version"], "reason": reason.strip()}
        updated = {"active": target, "previous": current, "history": [event, *release["history"]]}
        _json(root / "release.json", updated)
    return updated


def monitoring(root: Path) -> dict:
    release = read_release(root)
    records = candidates(root)
    latest = records[0] if records else None
    served = {event["to"] for event in release["history"]}
    previous = release["previous"]
    active = release["active"]
    status = None
    if latest:
        status = latest["status"]
        if active and active["version"] == latest["version"]:
            status = "active"
        elif previous and previous["version"] == latest["version"]:
            status = "previous"
        elif latest["version"] in served:
            status = "archived"
    return {
        "previous_version": previous["version"] if previous else None,
        "candidate_version": latest["version"] if latest else None,
        "candidate_status": status,
        "last_evaluated_at": latest["created_at"] if latest else None,
        "last_release_at": release["history"][0]["at"] if release["history"] else None,
    }
