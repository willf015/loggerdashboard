-- =====================================================================
-- MIGRATION TEMPLATE - Use this as a base for future migrations
-- =====================================================================
-- File naming convention: NNN_description.sql (e.g., 003_add_feature.sql)
-- 
-- Before running:
-- 1. Follow the naming convention with incremental numbering
-- 2. Include both UP (apply) and DOWN (rollback) sections
-- 3. Update ROLLBACK section at the end
-- 4. Test on a staging database first

-- =====================================================================
-- UP - Apply migration
-- =====================================================================

-- Example: Add a new column
-- ALTER TABLE users
-- ADD COLUMN new_field VARCHAR(255);

-- Example: Create a new table
-- CREATE TABLE example_table (
--   id SERIAL PRIMARY KEY,
--   user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
--   data TEXT,
--   created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
-- );

-- Record migration
-- INSERT INTO migration_tracker (migration_name, checksum)
-- VALUES ('003_migration_template.sql', 'checksum-value')
-- ON CONFLICT (migration_name) DO NOTHING;

-- =====================================================================
-- DOWN - Rollback (if needed)
-- =====================================================================
-- 
-- To rollback, run the statements below:
-- 
-- DROP TABLE IF EXISTS example_table;
-- ALTER TABLE users DROP COLUMN IF EXISTS new_field;
-- DELETE FROM migration_tracker WHERE migration_name = '003_migration_template.sql';
