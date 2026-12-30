-- "pnpm test" is not recorded (a check of one's own code, no number, no fixtures): its tables go away.
DROP VIEW testrecord.run_summary;
DROP TABLE testrecord.web_single_record;
DROP TABLE testrecord.web_single_run;
DROP TABLE testrecord.app_single_record;
DROP TABLE testrecord.app_single_run;

-- One row for every numbered run. success: it passed, with committed test code, on one server version from start to end.
-- reason says why a run is not a success. The tests themselves are in the record tables.
CREATE VIEW testrecord.run_summary AS
SELECT platform, run_no, device, status, result,
  reason IS NULL AS success, reason, tests, passed, failed, unfinished, started_at, finished_at
FROM (
  SELECT *, CASE
    WHEN status = 'running' THEN 'running'
    WHEN status = 'blocked' THEN 'interrupted'
    WHEN result IS DISTINCT FROM 'passed' THEN 'failed'
    WHEN test_dirty IS DISTINCT FROM false THEN 'uncommitted or unknown test code'
    WHEN server_version IS NULL OR server_version IS DISTINCT FROM server_version_end THEN 'server changed or unknown'
  END AS reason
  FROM (
  SELECT 'web' AS platform, p.run_no, p.device, p.status::text AS status, r.result::text AS result,
    p.server_version, p.server_version_end, p.test_dirty, p.started_at, p.finished_at, t.*
  FROM testrecord.run_progress p
  LEFT JOIN testrecord.web_test_report r ON r.run_no = p.run_no
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS tests, count(*) FILTER (WHERE last_try.status = 'passed')::int AS passed,
      count(*) FILTER (WHERE last_try.status = 'failed')::int AS failed,
      count(*) FILTER (WHERE last_try.status = 'running')::int AS unfinished
    FROM (SELECT DISTINCT ON (test_case, name) c.status FROM testrecord.web_test_record c
          WHERE c.run_no = p.run_no AND c.kind = 'spec' ORDER BY test_case, name, attempt DESC, id DESC) last_try
  ) t
  WHERE p.platform = 'web'
  UNION ALL
  SELECT 'app' AS platform, p.run_no, p.device, p.status::text AS status, r.result::text AS result,
    p.server_version, p.server_version_end, p.test_dirty, p.started_at, p.finished_at, t.*
  FROM testrecord.run_progress p
  LEFT JOIN testrecord.app_test_report r ON r.run_no = p.run_no
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS tests, count(*) FILTER (WHERE last_try.status = 'passed')::int AS passed,
      count(*) FILTER (WHERE last_try.status = 'failed')::int AS failed,
      count(*) FILTER (WHERE last_try.status = 'running')::int AS unfinished
    FROM (SELECT DISTINCT ON (test_case, name) c.status FROM testrecord.app_test_record c
          WHERE c.run_no = p.run_no AND c.kind = 'spec' ORDER BY test_case, name, attempt DESC, id DESC) last_try
  ) t
  WHERE p.platform = 'app'
  ) runs
) judged;
