# Pre-deployment checklist for the security fixes

Prepared 11 December 2026 for the release owner. The steps below are instructions for a future rollout. Keep evidence in restricted release records. Record counts, pass/fail and timestamps only.

## Migration order and recovery

| Order | File | Expected effect | Recovery |
| --- | --- | --- | --- |
| 1 | [Shared runtime state](../../scripts/migrations/20261211_runtime_state.sql) | Adds the runtime table and its expiry index. Receives quotas, leases, caches and cooldowns. Run check A. | If the app rolls back, keep the additive table and index. Removing or clearing shared state can reset active limits and leases. Reconcile an existing table of the wrong shape before retrying. |
| 2 | [Deleted-account redaction](../../scripts/migrations/20261211_redact_deleted_accounts.sql) | Four updates inside a transaction. Redacts attributable audit and feedback text, clears linkage and preserves unrelated records. Run check B. | A failed uncommitted transaction rolls back. Committed redaction has no inverse SQL. Establish a restricted Neon restore point first. If recovery is authorized, restore to a separate restricted branch, compare aggregates and reconcile only permitted records. Returning a whole branch to service can lose later writes and reintroduce erased data. |

PostgreSQL 16 or later is required for the JSON checks. The [SQLite variant](../../scripts/migrations/sqlite/20261211_redact_deleted_accounts.sql) is for local SQLite. Use the PostgreSQL file on Neon. These steps assume the existing application schema and an authorized migration role. The résumé endpoints also require the active flag from the earlier [PostgreSQL compatibility migration](../../scripts/migrations/20261127_learning_postgres_compat.sql). Resolve an absent prerequisite on the rehearsal branch before promotion. For an existing local SQLite installation, inspect `PRAGMA table_info(resumes)` and schedule the corrected local initializer separately if the column is missing.

## Branch, staging and production

| Environment | Operator actions | Verification and promotion decision |
| --- | --- | --- |
| Neon rehearsal branch | In the intended project, create a restricted branch from the target baseline. Use schema-only branching and synthetic records when representative. If historical-data assessment requires a data-bearing branch, obtain the data owner's authorization and set a retention deadline. Verify target branch in Neon, restore window, role and schema search path. | Run the preflight and record check B counts before any change. Apply migration 1 and run A. Apply migration 2 and run B. On unchanged fixture data, rerun both and repeat A/B. Require zero remaining attributable rows, expected results for a synthetic active control and unchanged results on the repeat. Record the database versions, counts and restore-point timestamp. |
| Staging | Select the dedicated staging branch and staging app environment. Confirm the current restore point, hostname restrictions and environment-variable presence. Record preflight and B, then apply 1, run A, apply 2 and run B. Build the matching app for staging. | Check sign-in, registration, anonymous scan, sign-out and shared quotas through the staging ingress using synthetic accounts. Confirm a second instance reads the same quota/cooldown. Record the screenshots below. Review any malformed or unlinked count with the data owner before promotion. |
| Production | Following the release owner's approval, select the production branch and environment. Verify its restore window, project and branch in the console. Record preflight and B. Apply 1 before serving app traffic that depends on shared state. Run A, apply 2, then run B. Roll out the approved application build. | Repeat A/B after rollout and the app smoke checks using dedicated synthetic accounts. Record error and rate-limit counts, owner and timestamp. Hold promotion or revert the application release if session issuance, shared state or challenges fail. Keep the documented restore point through the agreed observation period. |

**Preflight** gives a version and table-presence checks. Confirm the expected schema name in the deployment record.

```sql
SELECT current_setting('server_version_num')::integer >= 160000 AS version_ok,
       current_schema() AS target_schema,
       to_regclass('users') IS NOT NULL AS users_present,
       to_regclass('admin_users') IS NOT NULL AS admins_present,
       to_regclass('visitors') IS NOT NULL AS visitors_present,
       to_regclass('feedback') IS NOT NULL AS feedback_present,
       to_regclass('audit_events') IS NOT NULL AS audit_present,
       EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = current_schema() AND table_name = 'resumes'
                 AND column_name = 'is_active') AS resume_active_flag_present;
```

**Check A** should return four non-nullable columns in order, the composite primary key on `(scope, entry_key)` and the non-unique expiry index on `(scope, expires_at)`. Expected column types are `text`, `text`, `text` and `bigint`.

```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = current_schema() AND table_name = 'runtime_state'
ORDER BY ordinal_position;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = current_schema() AND tablename = 'runtime_state'
ORDER BY indexname;
```

**Check B** produces aggregate counts only. The first four counts should reach zero for the snapshot covered by a successful migration. The final two counts inform separate retention decisions. Capture before and after counts in a quiet window so that new writes are distinguishable.

```sql
WITH orphan_visitors AS (
  SELECT v.id, v.anonymous_id FROM visitors v
  WHERE v.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = v.user_id)
), targets AS (
  SELECT a.id, a.metadata_json,
    CASE WHEN a.metadata_json IS JSON OBJECT AND pg_input_is_valid(a.metadata_json, 'jsonb')
      THEN a.metadata_json::jsonb ->> (CASE WHEN a.event_type = 'ADMIN_USER_CREATED'
        THEN 'createdUserId' ELSE 'userId' END)
    END AS target_id
  FROM audit_events a WHERE a.event_type IN ('ADMIN_USER_CREATED','ADMIN_USER_UPDATED')
)
SELECT
  (SELECT count(*) FROM audit_events a
   WHERE (a.description IS DISTINCT FROM 'Personal data removed.' OR a.metadata_json IS NOT NULL)
     AND ((a.actor_type = 'USER' AND a.actor_id IS NOT NULL AND NOT EXISTS
             (SELECT 1 FROM users u WHERE u.id = a.actor_id))
       OR (a.actor_type = 'VISITOR' AND EXISTS
             (SELECT 1 FROM orphan_visitors v WHERE a.actor_id IN (v.id, v.anonymous_id)))
       OR (a.actor_type = 'ADMIN' AND a.actor_id IS NOT NULL AND a.event_type = 'ADMIN_LOGGED_OUT'
           AND NOT EXISTS (SELECT 1 FROM admin_users au WHERE au.id = a.actor_id)
           AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.actor_id)))) AS outstanding_actor_audits,
  (SELECT count(*) FROM targets t WHERE t.target_id IS NOT NULL AND NOT EXISTS
     (SELECT 1 FROM users u WHERE u.id = t.target_id)) AS outstanding_target_audits,
  (SELECT count(*) FROM audit_events a WHERE a.event_type = 'ADMIN_USER_DELETED'
    AND (a.description IS DISTINCT FROM 'Deleted an account and purged associated candidate records.'
      OR a.metadata_json LIKE '%"deletedUserName"%' OR a.metadata_json LIKE '%"deletedUserEmail"%'))
    AS outstanding_delete_audits,
  (SELECT count(*) FROM feedback f WHERE
     (f.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = f.user_id))
     OR (f.user_id IS NULL AND EXISTS
       (SELECT 1 FROM orphan_visitors v WHERE f.visitor_id IN (v.id, v.anonymous_id))))
    AS outstanding_linked_feedback,
  (SELECT count(*) FROM targets t WHERE t.metadata_json IS NOT NULL
    AND NOT (t.metadata_json IS JSON OBJECT AND pg_input_is_valid(t.metadata_json, 'jsonb')))
    AS unparseable_account_metadata,
  (SELECT count(*) FROM feedback f WHERE f.user_id IS NULL AND f.visitor_id IS NULL
    AND (f.message IS DISTINCT FROM '[removed]' OR f.suggestions IS NOT NULL))
    AS unlinked_feedback_with_content;
```

## Environment-variable names

| Purpose | Names | Release check |
| --- | --- | --- |
| Turnstile | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Supply the first at build time and the second at server runtime. Both belong to the widget authorized for that environment's hostname. |
| Trusted ingress | `VERCEL`, `TRUSTED_CLIENT_IP_HEADER` | Vercel supplies its platform marker and overwrites the platform client-IP header. On another ingress, select a supported header the ingress overwrites, block direct access and verify independent fixture clients get separate buckets. Missing or invalid IPs use a shared fallback bucket. |
| Firebase web application | `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | All four enable the client. Check environment scope, project alignment, the app auth hostname and the Google redirect configuration. Rebuild after public configuration changes. |
| Additional Firebase web settings | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Match the registered web app when supplied. |
| Firebase Admin | `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Server runtime only. Match the web project. Confirm the emulator-only settings `FIREBASE_AUTH_EMULATOR_HOST` and `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` are absent in hosted environments. |
| Application session and database | `ADMIN_SESSION_SECRET`, `POSTGRES_URL`, `DATABASE_URL`, `NEON_DATABASE_URL` | Verify a strong session-signing secret and the intended database binding. The server uses the first configured database name in the displayed order. |

## Console and browser evidence

- [ ] Firebase Authentication password policy screenshot showing **Require** and minimum length **10** in the correct environment.
- [ ] Firebase Authentication or Google Cloud Identity Platform screenshot showing email enumeration protection enabled. Confirm Google and email/password providers, the intended authorized domains and redirect registration in the same project.
- [ ] Cloudflare Turnstile screenshot showing the widget's permitted application hostnames. Capture the widget on the staging sign-in and registration pages and the accepted `auth_login` and `auth_register` actions in aggregated analytics when available.
- [ ] Using synthetic browser sessions, confirm an incomplete challenge prevents app sign-in and registration. Confirm completion allows registration to reach mailbox verification and permits a verified identity to obtain a tab session. Check the anonymous ATS action separately. The application challenge protects application endpoints. Firebase controls govern requests made directly to its public APIs.
- [ ] Crop key fields, identifiers, account addresses, browser storage, request headers and network payloads from screenshots. Attach the evidence and operator approval to the restricted release record.

## Historical feedback decision

Feedback can contain identifying details in free text even when its account and visitor links have disappeared. An unlinked row alone does not establish that an account was deleted. Record a policy owner, purpose, cutoff, treatment of backups and any legal holds before authorizing a data change.

| Option | Consequence |
| --- | --- |
| Retain unlinked feedback for an explicit, justified term | Preserves qualitative feedback and carries continuing identification risk. Restrict access and define an expiry date. |
| Redact historical free text and suggestions while retaining approved non-identifying statistics | Preserves limited operational history and reduces disclosure risk. Text recovery depends on a restricted pre-change restore point. |
| Delete eligible historical feedback under an approved retention schedule | Minimizes retained information and removes the underlying feedback history. A separate authorized data change is required. |

**Recommendation.** Redact historical unlinked free text beyond an owner-approved retention period and preserve only necessary non-identifying aggregates. Use an aggregate preview and a separately approved, bounded change. Keep active linked feedback and new anonymous submissions subject to their own stated retention period. Record malformed audit metadata and the twelve historical Git database paths for separate owner review.

[Security verification](VERIFY_2026-12-11.md) · [Fix log](FIX_LOG.md) · [Firebase rollout guide](../FIREBASE_AUTH_MIGRATION.md)
