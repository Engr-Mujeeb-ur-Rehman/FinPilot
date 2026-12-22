import { account, signIn, requireUser, bodyOf, json, sql, fail, now } from './auth.mjs';

const history = `SELECT p.id,p.ticker,p.as_of_session,p.target_session,p.as_of_close,p.probability_up,
  CASE p.predicted_direction WHEN 1 THEN 'UP' ELSE 'DOWN' END direction, p.created_at saved_at,
  m.version model_version, o.target_close realized_close,
  CASE o.actual_direction WHEN 1 THEN 'UP' WHEN 0 THEN 'DOWN' END realized_direction,
  CASE o.is_correct WHEN 1 THEN 'correct' WHEN 0 THEN 'incorrect' ELSE 'pending' END outcome_status
  FROM predictions p JOIN model_versions m ON m.id=p.model_version_id
  LEFT JOIN prediction_outcomes o ON o.prediction_id=p.id WHERE p.user_id=?`;
const saved = (r) => ({ ...r, calibrated: false });
const symbol = (s) => typeof s === 'string' && /^[A-Z]{1,5}$/.test(s);

async function route(req, db) {
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
    fail(400, 'HTTPS required.');
  if (!url.pathname.startsWith('/api/v1/')) fail(404, 'Not found.');
  const path = url.pathname.slice(7),
    key = req.method + ' ' + path;
  if (key === 'GET /health') return json({ status: 'ok', api_version: 'v1', mode: 'cloudflare' });
  if (key === 'POST /auth/register' || key === 'POST /auth/login')
    return signIn(req, db, key.endsWith('register'));
  const user = await requireUser(req, db);
  if (path.startsWith('/auth/')) return account(req, db, user, key);
  const id = user.id;
  const q = (text, ...args) => sql(db, text, ...args);
  const all = async (text, ...args) => (await q(text, ...args).all()).results;
  if (key === 'GET /models/status') {
    const models = await all(
      'SELECT id,name,version,status,feature_schema_version,training_period_start,training_period_end,created_at FROM model_versions',
    );
    return json({
      active_model_version: models.find((m) => m.status === 'active')?.version ?? null,
      models: models.map((m) => ({ ...m, metrics: [] })),
    });
  }
  // Outcomes, like predictions, come from the account's own device. Never
  // include them as trusted holdout metrics or share them between accounts.
  if (key === 'POST /predictions/outcomes') {
    const { outcomes } = await bodyOf(req);
    if (!Array.isArray(outcomes) || !outcomes.length || outcomes.length > 40)
      fail(422, 'Invalid outcomes.');
    await db.batch(
      outcomes.map((o) => {
        if (
          !Number.isSafeInteger(o?.id) ||
          !Number.isFinite(o.close) ||
          o.close <= 0 ||
          o.close > 1e10
        )
          fail(422, 'Invalid close.');
        return q(
          `INSERT OR IGNORE INTO prediction_outcomes(prediction_id,target_close,actual_direction,actual_return,is_correct,evaluated_at)
        SELECT id,?,(? > as_of_close),?/as_of_close-1,(predicted_direction=(? > as_of_close)),?
        FROM predictions WHERE id=? AND user_id=? AND target_session=? AND target_session<=date('now')`,
          o.close,
          o.close,
          o.close,
          o.close,
          now(),
          o.id,
          id,
          o.session,
        );
      }),
    );
    return json(null, 204);
  }
  if (key === 'GET /experiences/similar') {
    const pid = Number(url.searchParams.get('prediction_id'));
    const ref = await q(
      'SELECT feature_snapshot_json,as_of_session FROM predictions WHERE id=? AND user_id=?',
      pid,
      id,
    ).first();
    if (!ref) fail(404, 'Prediction not found.');
    const features = JSON.parse(ref.feature_snapshot_json);
    if (!Array.isArray(features) || features.length !== 15) return json([]);
    const rows = await all(
      `SELECT p.id,p.ticker,p.as_of_session,p.feature_snapshot_json,o.actual_return,o.actual_direction
      FROM predictions p JOIN prediction_outcomes o ON p.id=o.prediction_id
      WHERE p.user_id=? AND p.target_session<=? ORDER BY p.as_of_session DESC LIMIT 100`,
      id,
      ref.as_of_session,
    );
    const cases = [];
    for (const row of rows) {
      const values = JSON.parse(row.feature_snapshot_json);
      if (!Array.isArray(values) || values.length !== features.length) continue;
      const distance = Math.hypot(...values.map((v, i) => v - features[i]));
      cases.push({
        id: String(row.id),
        ticker: row.ticker,
        matched_session: row.as_of_session,
        similarity_score: 1 / (1 + distance),
        regime_summary: values[1] >= 0 ? 'Positive five-day trend' : 'Negative five-day trend',
        realized_next_return_pct: 100 * row.actual_return,
        realized_direction: row.actual_direction ? 'UP' : 'DOWN',
      });
    }
    return json(cases.sort((a, b) => b.similarity_score - a.similarity_score).slice(0, 5));
  }
  if (key === 'GET /preferences' || key === 'PUT /preferences') {
    if (req.method === 'PUT') {
      const b = await bodyOf(req);
      if (
        !['moderate', 'aggressive', 'conservative'].includes(b.risk_level) ||
        (b.investment_horizon != null &&
          (typeof b.investment_horizon !== 'string' || b.investment_horizon.length > 100))
      )
        fail(422, 'Invalid preferences.');
      await q(
        'UPDATE user_preferences SET risk_level=?,investment_horizon=?,updated_at=? WHERE user_id=?',
        b.risk_level,
        b.investment_horizon ?? null,
        now(),
        id,
      ).run();
    }
    return json(
      await q(
        'SELECT risk_level,investment_horizon FROM user_preferences WHERE user_id=?',
        id,
      ).first(),
    );
  }
  if (key === 'GET /portfolios') {
    const [portfolios, holdings] = await db.batch([
      q('SELECT id,name,created_at FROM portfolios WHERE user_id=? ORDER BY id', id),
      q(
        'SELECT h.* FROM portfolio_holdings h JOIN portfolios p ON p.id=h.portfolio_id WHERE p.user_id=?',
        id,
      ),
    ]);
    return json(
      portfolios.results.map((p) => ({
        ...p,
        holdings: holdings.results.filter((h) => h.portfolio_id === p.id),
      })),
    );
  }
  if (key === 'POST /portfolios') {
    const b = await bodyOf(req);
    if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 80)
      fail(422, 'Invalid name.');
    const row = await q(
      'INSERT INTO portfolios(user_id,name,created_at) VALUES(?,?,?) RETURNING id,name,created_at',
      id,
      b.name.trim(),
      now(),
    ).first();
    return json({ ...row, holdings: [] }, 201);
  }
  const holding = path.match(/^\/portfolios\/(\d+)\/holdings(?:\/(\d+))?$/);
  if (holding) {
    const pid = Number(holding[1]),
      hid = Number(holding[2]);
    if (!(await q('SELECT id FROM portfolios WHERE user_id=? AND id=?', id, pid).first()))
      fail(404, 'Portfolio not found.');
    if (req.method === 'DELETE' && hid) {
      const row = await q(
        'DELETE FROM portfolio_holdings WHERE portfolio_id=? AND id=? RETURNING id',
        pid,
        hid,
      ).first();
      if (!row) fail(404, 'Holding not found.');
      return json(null, 204);
    }
    const b = await bodyOf(req),
      t = now();
    const valid = (v, min) => Number.isFinite(v) && v >= min && v <= 1e12;
    if (
      (b.quantity != null && !valid(b.quantity, 1e-10)) ||
      (b.average_cost != null && !valid(b.average_cost, 0))
    )
      fail(422, 'Invalid amount.');
    if (
      req.method === 'POST' &&
      !holding[2] &&
      symbol(b.ticker) &&
      b.quantity &&
      b.average_cost != null
    ) {
      return json(
        await q(
          `INSERT INTO portfolio_holdings(portfolio_id,ticker,quantity,average_cost,created_at,updated_at)
        VALUES(?,?,?,?,?,?) ON CONFLICT(portfolio_id,ticker) DO UPDATE SET quantity=excluded.quantity,
        average_cost=excluded.average_cost,updated_at=excluded.updated_at RETURNING *`,
          pid,
          b.ticker,
          b.quantity,
          b.average_cost,
          t,
          t,
        ).first(),
        201,
      );
    }
    if (req.method === 'PATCH' && hid) {
      const row = await q(
        'UPDATE portfolio_holdings SET quantity=COALESCE(?,quantity),average_cost=COALESCE(?,average_cost),updated_at=? WHERE portfolio_id=? AND id=? RETURNING *',
        b.quantity ?? null,
        b.average_cost ?? null,
        t,
        pid,
        hid,
      ).first();
      if (!row) fail(404, 'Holding not found.');
      return json(row);
    }
    fail(422, 'Invalid holding.');
  }
  if (key === 'GET /predictions/history')
    return json((await all(history + ' ORDER BY p.id DESC LIMIT 100', id)).map(saved));
  if (key === 'POST /predictions') {
    const b = await bodyOf(req);
    const date = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
    if (
      !symbol(b.ticker) ||
      !date(b.as_of_session) ||
      !date(b.target_session) ||
      b.target_session <= b.as_of_session ||
      !Number.isFinite(b.probability_up) ||
      b.probability_up < 0 ||
      b.probability_up > 1 ||
      !Number.isFinite(b.as_of_close) ||
      b.as_of_close <= 0
    )
      fail(422, 'Invalid prediction.');
    if (
      !Array.isArray(b.features) ||
      b.features.length !== 15 ||
      !b.features.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6)
    )
      fail(422, 'Invalid features.');
    const row = await q(
      `INSERT INTO predictions(user_id,model_version_id,ticker,as_of_session,target_session,as_of_close,predicted_direction,
      probability_up,is_calibrated,feature_schema_version,feature_snapshot_json,created_at)
      VALUES(?,1,?,?,?,?,?,?,0,'p1-v1',?,?) ON CONFLICT DO NOTHING RETURNING id`,
      id,
      b.ticker,
      b.as_of_session,
      b.target_session,
      b.as_of_close,
      Number(b.probability_up >= 0.5),
      b.probability_up,
      JSON.stringify(b.features),
      now(),
    ).first();
    return json({
      ...saved(
        await q(
          history + ' AND p.ticker=? AND p.as_of_session=? AND p.model_version_id=1',
          id,
          b.ticker,
          b.as_of_session,
        ).first(),
      ),
      created: !!row,
    });
  }
  if (path.startsWith('/admin/')) {
    if (user.role !== 'admin') fail(403, 'Administrator access required.');
    if (key === 'GET /admin/login-events')
      return json(await all('SELECT * FROM login_events ORDER BY id DESC LIMIT 100'));
    if (key === 'GET /admin/stats')
      return json({
        ...(await q(
          `SELECT count(*) total_users,sum(is_active) active_users,
      count(*)-sum(is_active) disabled_users,sum(role='admin') admin_users,sum(created_at>=?) new_users_7d,
      (SELECT count(*) FROM auth_sessions WHERE expires_at>?) active_sessions,(SELECT count(*) FROM portfolios) total_portfolios,
      (SELECT count(*) FROM portfolio_holdings) total_holdings,(SELECT count(*) FROM predictions) total_predictions FROM users`,
          new Date(Date.now() - 604800000).toISOString(),
          now(),
        ).first()),
        generated_at: now(),
      });
    const list = `SELECT u.id,u.email,u.display_name full_name,u.role,u.is_active,u.created_at,u.last_login_at,
      (SELECT count(*) FROM portfolios WHERE user_id=u.id) portfolio_count,
      (SELECT count(*) FROM portfolio_holdings h JOIN portfolios p ON h.portfolio_id=p.id WHERE p.user_id=u.id) holding_count,
      (SELECT count(*) FROM predictions WHERE user_id=u.id) prediction_count,
      (SELECT count(*) FROM auth_sessions s WHERE s.user_id=u.id AND expires_at>?) active_sessions FROM users u`;
    if (key === 'GET /admin/users') {
      const term = (url.searchParams.get('search') || '').toLowerCase(),
        role = url.searchParams.get('role'),
        status = url.searchParams.get('status');
      return json(
        (await all(list, now()))
          .map((u) => ({ ...u, is_active: !!u.is_active }))
          .filter(
            (u) =>
              (!role || role === u.role) &&
              (!status || status === (u.is_active ? 'active' : 'disabled')) &&
              (u.email + ' ' + u.full_name).toLowerCase().includes(term),
          ),
      );
    }
    const target = Number(path.match(/^\/admin\/users\/(\d+)$/)?.[1]);
    if (target && target !== id) {
      if (req.method === 'DELETE') {
        await q("DELETE FROM users WHERE id=? AND role='user'", target).run();
        return json(null, 204);
      }
      if (req.method === 'PATCH') {
        const b = await bodyOf(req);
        if (
          (b.role != null && !['admin', 'user'].includes(b.role)) ||
          (b.is_active != null && typeof b.is_active !== 'boolean')
        )
          fail(422, 'Invalid access settings.');
        await db.batch([
          q(
            "UPDATE users SET role=COALESCE(?,role), is_active=COALESCE(?,is_active) WHERE id=? AND (role='user' OR EXISTS(SELECT 1 FROM users WHERE role='admin' AND is_active=1 AND id<>?))",
            b.role ?? null,
            b.is_active == null ? null : Number(b.is_active),
            target,
            target,
          ),
          q('DELETE FROM auth_sessions WHERE user_id=?', target),
        ]);
        const row = await q(list + ' WHERE u.id=?', now(), target).first();
        if (!row) fail(404, 'Unknown user.');
        return json({ ...row, is_active: !!row.is_active });
      }
    }
    fail(403, 'Action unavailable.');
  }
  fail(404, 'Unknown endpoint.');
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env.DB);
    } catch (error) {
      if (error instanceof Response) return error;
      return json({ detail: 'Service unavailable. Please try again.' }, 503);
    }
  },
};
