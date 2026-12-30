-- CreateTable
CREATE TABLE "testrecord"."web_single_run" (
    "id" SERIAL NOT NULL,
    "device" TEXT,
    "status" "testrecord"."RunStatus" NOT NULL DEFAULT 'running',
    "result" "testrecord"."ReportResult",
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_signal_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "server_version" TEXT,
    "server_version_end" TEXT,
    "target_version" TEXT,
    "test_commit" TEXT,
    "test_dirty" BOOLEAN,

    CONSTRAINT "web_single_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "testrecord"."web_single_record" (
    "id" SERIAL NOT NULL,
    "single_run_id" INTEGER NOT NULL,
    "kind" "testrecord"."CodeKind" NOT NULL,
    "test_case" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "parent_id" INTEGER,
    "status" "testrecord"."CodeResultStatus" NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,
    "duration_ms" INTEGER NOT NULL,

    CONSTRAINT "web_single_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "testrecord"."app_single_run" (
    "id" SERIAL NOT NULL,
    "device" TEXT,
    "status" "testrecord"."RunStatus" NOT NULL DEFAULT 'running',
    "result" "testrecord"."ReportResult",
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_signal_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "server_version" TEXT,
    "server_version_end" TEXT,
    "target_version" TEXT,
    "test_commit" TEXT,
    "test_dirty" BOOLEAN,

    CONSTRAINT "app_single_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "testrecord"."app_single_record" (
    "id" SERIAL NOT NULL,
    "single_run_id" INTEGER NOT NULL,
    "kind" "testrecord"."CodeKind" NOT NULL,
    "test_case" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "parent_id" INTEGER,
    "status" "testrecord"."CodeResultStatus" NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,
    "duration_ms" INTEGER NOT NULL,

    CONSTRAINT "app_single_record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "web_single_record_single_run_id_idx" ON "testrecord"."web_single_record"("single_run_id");

-- CreateIndex
CREATE INDEX "app_single_record_single_run_id_idx" ON "testrecord"."app_single_record"("single_run_id");

-- AddForeignKey
ALTER TABLE "testrecord"."web_single_record" ADD CONSTRAINT "web_single_record_single_run_id_fkey" FOREIGN KEY ("single_run_id") REFERENCES "testrecord"."web_single_run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "testrecord"."app_single_record" ADD CONSTRAINT "app_single_record_single_run_id_fkey" FOREIGN KEY ("single_run_id") REFERENCES "testrecord"."app_single_run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One row for every run. success: it passed, with committed test code, on one server version from start to end.
-- reason says why a run is not a success. The tests themselves are in the record tables.
CREATE VIEW testrecord.run_summary AS
SELECT platform, run_type, run_no, status, result,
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
  SELECT 'web' AS platform, 'numbered' AS run_type, p.run_no, p.status::text AS status, r.result::text AS result,
    p.server_version, p.server_version_end, p.test_dirty, p.started_at, p.finished_at, t.*
  FROM testrecord.run_progress p
  LEFT JOIN testrecord.web_test_report r ON r.run_no = p.run_no
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS tests, count(*) FILTER (WHERE status = 'passed')::int AS passed,
      count(*) FILTER (WHERE status = 'failed')::int AS failed,
      count(*) FILTER (WHERE status = 'running')::int AS unfinished
    FROM (SELECT DISTINCT ON (test_case, name) status FROM testrecord.web_test_record
          WHERE run_no = p.run_no AND kind = 'spec' ORDER BY test_case, name, attempt DESC, id DESC) last_try
  ) t
  WHERE p.platform = 'web'
  UNION ALL
  SELECT 'web', 'single', s.id, s.status::text, s.result::text,
    s.server_version, s.server_version_end, s.test_dirty, s.started_at, s.finished_at, t.*
  FROM testrecord.web_single_run s
  CROSS JOIN LATERAL (
    SELECT count(*)::int, count(*) FILTER (WHERE status = 'passed')::int,
      count(*) FILTER (WHERE status = 'failed')::int, count(*) FILTER (WHERE status = 'running')::int
    FROM (SELECT DISTINCT ON (test_case, name) status FROM testrecord.web_single_record
          WHERE single_run_id = s.id AND kind = 'spec' ORDER BY test_case, name, attempt DESC, id DESC) last_try
  ) t
  UNION ALL
  SELECT 'app' AS platform, 'numbered' AS run_type, p.run_no, p.status::text AS status, r.result::text AS result,
    p.server_version, p.server_version_end, p.test_dirty, p.started_at, p.finished_at, t.*
  FROM testrecord.run_progress p
  LEFT JOIN testrecord.app_test_report r ON r.run_no = p.run_no
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS tests, count(*) FILTER (WHERE status = 'passed')::int AS passed,
      count(*) FILTER (WHERE status = 'failed')::int AS failed,
      count(*) FILTER (WHERE status = 'running')::int AS unfinished
    FROM (SELECT DISTINCT ON (test_case, name) status FROM testrecord.app_test_record
          WHERE run_no = p.run_no AND kind = 'spec' ORDER BY test_case, name, attempt DESC, id DESC) last_try
  ) t
  WHERE p.platform = 'app'
  UNION ALL
  SELECT 'app', 'single', s.id, s.status::text, s.result::text,
    s.server_version, s.server_version_end, s.test_dirty, s.started_at, s.finished_at, t.*
  FROM testrecord.app_single_run s
  CROSS JOIN LATERAL (
    SELECT count(*)::int, count(*) FILTER (WHERE status = 'passed')::int,
      count(*) FILTER (WHERE status = 'failed')::int, count(*) FILTER (WHERE status = 'running')::int
    FROM (SELECT DISTINCT ON (test_case, name) status FROM testrecord.app_single_record
          WHERE single_run_id = s.id AND kind = 'spec' ORDER BY test_case, name, attempt DESC, id DESC) last_try
  ) t
  ) runs
) judged;
