-- DEPRECATED COMPATIBILITY FILE.
-- The canonical, society-scoped RBAC schema is defined by:
--   001_initial_foundation.sql
--   002_role_permissions.sql
--
-- This historical migration used a global roles table (unique role code) and
-- singular permission codes. That schema conflicts with the current API, which
-- requires roles to be scoped by society_id and uses the canonical permission
-- codes from 002_role_permissions.sql.
--
-- Keep this file as a no-op so existing setup instructions that apply every
-- numbered SQL file in lexical order do not fail or create a second RBAC model.
DO $$
BEGIN
  RAISE NOTICE 'Skipping deprecated global RBAC schema; use 002_role_permissions.sql';
END
$$;
