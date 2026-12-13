BEGIN;

UPDATE audit_events
SET description = 'Personal data removed.', metadata_json = NULL
WHERE (description <> 'Personal data removed.' OR metadata_json IS NOT NULL)
  AND (
    (actor_type = 'USER' AND actor_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM users WHERE users.id = audit_events.actor_id))
    OR (actor_type = 'VISITOR' AND EXISTS (
      SELECT 1 FROM visitors v WHERE audit_events.actor_id IN (v.id, v.anonymous_id)
        AND v.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE users.id = v.user_id)
    ))
    OR (actor_type = 'ADMIN' AND actor_id IS NOT NULL AND event_type = 'ADMIN_LOGGED_OUT'
      AND NOT EXISTS (SELECT 1 FROM admin_users WHERE admin_users.id = audit_events.actor_id)
      AND NOT EXISTS (SELECT 1 FROM users WHERE users.id = audit_events.actor_id))
  );

-- Account-management events belong to the administrator but also identify the target.
WITH account_changes AS (
  SELECT id, CASE WHEN metadata_json IS JSON OBJECT AND pg_input_is_valid(metadata_json, 'jsonb') THEN
    CAST(metadata_json AS jsonb) ->> (CASE event_type WHEN 'ADMIN_USER_CREATED' THEN 'createdUserId' ELSE 'userId' END)
  END AS target_user_id
  FROM audit_events WHERE event_type IN ('ADMIN_USER_CREATED', 'ADMIN_USER_UPDATED')
)
UPDATE audit_events
SET description = 'Personal data removed.', metadata_json = NULL
WHERE id IN (
  SELECT id FROM account_changes WHERE target_user_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM users WHERE users.id = account_changes.target_user_id)
);

UPDATE audit_events
SET description = 'Deleted an account and purged associated candidate records.', metadata_json = NULL
WHERE event_type = 'ADMIN_USER_DELETED'
  AND (description <> 'Deleted an account and purged associated candidate records.'
    OR metadata_json LIKE '%"deletedUserName"%' OR metadata_json LIKE '%"deletedUserEmail"%');

UPDATE feedback
SET user_id = NULL, visitor_id = NULL, message = '[removed]', suggestions = NULL
WHERE (user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE users.id = feedback.user_id))
  OR (user_id IS NULL AND EXISTS (
    SELECT 1 FROM visitors v WHERE feedback.visitor_id IN (v.id, v.anonymous_id)
      AND v.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE users.id = v.user_id)
  ));

COMMIT;
