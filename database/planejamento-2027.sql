-- ENSPS 2027: piloto isolado, sem migrar bases existentes.
-- Cada gravação cria uma revisão imutável. Nenhum dado real neste arquivo.
CREATE TABLE IF NOT EXISTS planning_pilot_revisions (
  plan_key TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version > 0),
  operation_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  saved_at TEXT NOT NULL,
  PRIMARY KEY (plan_key, version),
  UNIQUE (plan_key, operation_id)
);
