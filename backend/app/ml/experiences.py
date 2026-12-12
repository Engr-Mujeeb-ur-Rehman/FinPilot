"""Point-in-time nearest neighbors from this user's resolved predictions."""

from __future__ import annotations

import json

import numpy as np

from app.db.database import get_connection
from app.services.feature_engineering import MODEL_FEATURE_COLUMNS


def similar_experiences(user_id: int, prediction_id: int, limit: int = 5) -> list[dict[str, object]]:
    with get_connection() as conn:
        query = conn.execute(
            "SELECT id, as_of_session, feature_schema_version, feature_snapshot_json "
            "FROM predictions WHERE id = ? AND user_id = ?",
            (prediction_id, user_id),
        ).fetchone()
        if query is None:
            return []
        candidates = conn.execute(
            "SELECT p.id, p.ticker, p.as_of_session, p.target_session, p.feature_snapshot_json, "
            "o.actual_return, o.actual_direction "
            "FROM predictions p JOIN prediction_outcomes o ON o.prediction_id = p.id "
            "WHERE p.user_id = ? AND p.id != ? AND p.feature_schema_version = ? "
            "AND p.target_session < ? ORDER BY p.as_of_session DESC, p.id DESC LIMIT 2000",
            (user_id, prediction_id, query["feature_schema_version"], query["as_of_session"]),
        ).fetchall()
    if not candidates:
        return []
    try:
        query_values = json.loads(query["feature_snapshot_json"])
        vector = np.array([float(query_values[name]) for name in MODEL_FEATURE_COLUMNS], dtype=np.float32)
        rows = []
        vectors = []
        for row in candidates:
            try:
                snapshot = json.loads(row["feature_snapshot_json"])
                candidate_vector = np.array([float(snapshot[name]) for name in MODEL_FEATURE_COLUMNS], dtype=np.float32)
            except (KeyError, TypeError, ValueError, json.JSONDecodeError):
                continue
            if np.isfinite(candidate_vector).all():
                rows.append(row)
                vectors.append(candidate_vector)
    except (KeyError, TypeError, ValueError, json.JSONDecodeError):
        return []
    if not rows or not np.isfinite(vector).all():
        return []
    matrix = np.stack(vectors)
    # Scale each feature on *eligible prior cases only*. The query cannot alter
    # the scale and future outcomes cannot enter the index.
    scale = matrix.std(axis=0)
    scale[scale < 1e-8] = 1.0
    center = matrix.mean(axis=0)
    matrix = (matrix - center) / scale
    vector = (vector - center) / scale
    matrix_norm = np.linalg.norm(matrix, axis=1, keepdims=True)
    matrix_norm[matrix_norm < 1e-8] = 1.0
    matrix = matrix / matrix_norm
    query_norm = max(float(np.linalg.norm(vector)), 1e-8)
    vector = (vector / query_norm).reshape(1, -1)
    count = min(max(limit, 1), 10, len(rows))
    try:
        import faiss

        index = faiss.IndexFlatIP(matrix.shape[1])
        index.add(np.ascontiguousarray(matrix, dtype=np.float32))
        similarities, indices = index.search(np.ascontiguousarray(vector, dtype=np.float32), count)
        ranked = [(int(i), float(score)) for i, score in zip(indices[0], similarities[0]) if i >= 0]
    except ImportError:
        scores = matrix @ vector[0]
        ranked = [(int(i), float(scores[i])) for i in np.argsort(-scores)[:count]]
    return [
        {
            "id": str(rows[index]["id"]),
            "ticker": str(rows[index]["ticker"]),
            "matched_session": str(rows[index]["as_of_session"]),
            "similarity_score": round(max(0.0, min(1.0, (score + 1.0) / 2.0)), 4),
            "regime_summary": "Prior resolved prediction with similar technical features",
            "realized_next_return_pct": round(float(rows[index]["actual_return"]) * 100.0, 4),
            "realized_direction": "UP" if int(rows[index]["actual_direction"]) == 1 else "DOWN",
        }
        for index, score in ranked
    ]
