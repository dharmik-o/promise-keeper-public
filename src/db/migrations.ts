import { migrationRunner } from '@forge/sql';

// SPEC 6.1. No foreign keys (not supported); UUID VARCHAR(36) keys; every statement idempotent.
const TABLES: [string, string][] = [
  ['v001_customers', `CREATE TABLE IF NOT EXISTS customers (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    source VARCHAR(10) NOT NULL,
    jsm_org_id VARCHAR(20) NULL,
    segment VARCHAR(50) NULL,
    is_demo TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`],
  ['v002_commitments', `CREATE TABLE IF NOT EXISTS commitments (
    id VARCHAR(36) PRIMARY KEY,
    customer_id VARCHAR(36) NOT NULL,
    title VARCHAR(300) NOT NULL,
    epic_key VARCHAR(30) NOT NULL,
    epic_id VARCHAR(20) NULL,
    promised_date DATE NOT NULL,
    value_usd DECIMAL(14,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    deal_type VARCHAR(12) NULL,
    deal_date DATE NULL,
    owner_account_id VARCHAR(128) NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'open',
    verdict VARCHAR(12) NULL,
    risk INT NULL,
    projected_finish DATE NULL,
    safe_date DATE NULL,
    last_scored_at TIMESTAMP NULL,
    last_alerted_verdict VARCHAR(12) NULL,
    source VARCHAR(10) NOT NULL DEFAULT 'ui',
    notes TEXT NULL,
    created_by VARCHAR(128) NULL,
    graph_sync_status VARCHAR(12) NULL,
    graph_synced_at TIMESTAMP NULL,
    is_demo TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_commitments_epic (epic_key),
    INDEX idx_commitments_customer (customer_id)
  )`],
  ['v003_epic_snapshots', `CREATE TABLE IF NOT EXISTS epic_snapshots (
    id VARCHAR(36) PRIMARY KEY,
    epic_key VARCHAR(30) NOT NULL,
    scored_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    total INT, done INT, in_progress INT, todo INT,
    effort_days DECIMAL(8,2), people INT, open_blockers INT, blocker_keys TEXT,
    unassigned_share DECIMAL(4,3), unstarted_share DECIMAL(4,3),
    epic_due DATE NULL, max_child_due DATE NULL, projected_finish DATE NULL,
    model_work_days INT, signals_json TEXT,
    INDEX idx_snapshots_epic (epic_key, scored_at)
  )`],
  ['v004_epic_evidence', `CREATE TABLE IF NOT EXISTS epic_evidence (
    epic_key VARCHAR(30) PRIMARY KEY,
    goal_id VARCHAR(255) NULL, goal_name VARCHAR(300) NULL, goal_url VARCHAR(500) NULL,
    goal_state VARCHAR(12) NULL, goal_state_at TIMESTAMP NULL,
    deploy_state VARCHAR(30) NULL, deploy_env VARCHAR(30) NULL, deploy_url VARCHAR(500) NULL, deploy_at TIMESTAMP NULL,
    team_name VARCHAR(200) NULL, team_members_json TEXT NULL,
    fetched_at TIMESTAMP NULL, fetched_by VARCHAR(128) NULL, errors_json TEXT NULL
  )`],
  ['v005_commitment_events', `CREATE TABLE IF NOT EXISTS commitment_events (
    id VARCHAR(36) PRIMARY KEY,
    commitment_id VARCHAR(36) NULL,
    epic_key VARCHAR(30) NULL,
    at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    kind VARCHAR(20) NOT NULL,
    from_verdict VARCHAR(12) NULL, to_verdict VARCHAR(12) NULL,
    message TEXT NULL,
    jira_comment_id VARCHAR(20) NULL,
    actor VARCHAR(128) NULL,
    INDEX idx_events_at (at)
  )`],
  ['v006_checks', `CREATE TABLE IF NOT EXISTS checks (
    id VARCHAR(36) PRIMARY KEY,
    customer_name VARCHAR(200), epic_key VARCHAR(30), requested_date DATE,
    verdict VARCHAR(12), projected_finish DATE NULL, safe_date DATE NULL,
    value_usd DECIMAL(14,2) NULL, source VARCHAR(10), actor VARCHAR(128),
    at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`],
  // Engineering sign-off: accepted / declined (NULL = awaiting since eng_at, or created_at if never set).
  ['v007_commitments_engineering', `ALTER TABLE commitments ADD COLUMN eng_status VARCHAR(12) NULL, ADD COLUMN eng_by VARCHAR(128) NULL,
    ADD COLUMN eng_note VARCHAR(300) NULL, ADD COLUMN eng_at TIMESTAMP NULL`],
];

const runner = TABLES.reduce((r, [name, ddl]) => r.enqueue(name, ddl), migrationRunner);

let ready: Promise<void> | null = null;

/** Runs pending migrations once per function instance; retries for up to 60 s while SQL is provisioning. */
export function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const deadline = Date.now() + 60_000;
    for (;;) {
      try {
        await runner.run();
        return;
      } catch (e) {
        if (Date.now() > deadline) throw e;
        await new Promise((r) => setTimeout(r, 2_000));
      }
    }
  })().catch((e) => {
    ready = null; // let the next call try again
    throw e;
  });
  return ready;
}
