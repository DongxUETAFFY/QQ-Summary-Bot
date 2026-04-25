DELETE FROM delivery_tasks
WHERE id NOT IN (
  SELECT MIN(id)
  FROM delivery_tasks
  GROUP BY summary_job_id, recipient_qq
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_tasks_summary_recipient
  ON delivery_tasks(summary_job_id, recipient_qq);
