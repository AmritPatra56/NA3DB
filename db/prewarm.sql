-- Reads every table and index the pages use into RAM (18.23).
--
-- The server's disk is slow: a page whose rows are not in RAM took 1.3 to 6.5 s on first
-- visit, 0.2 to 1.2 s after. Everything but the atoms (about 36 GB) fits in RAM; atom_site
-- (about 104 GB) does not, and no page reads it. Indexes come first: their lookups are the
-- scattered reads the disk is slowest at.
--
-- Changes no data. RAM is emptied on a restart, and a full load or pg_dump can push some
-- out, so run it again after those. db/prewarm.test.js checks the list.

CREATE EXTENSION IF NOT EXISTS pg_prewarm;

DO $$
DECLARE
    r record;
    started timestamptz := clock_timestamp();
    done bigint := 0;
BEGIN
    FOR r IN
        SELECT c.oid, c.relname, c.relkind
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          LEFT JOIN pg_index x ON x.indexrelid = c.oid
          LEFT JOIN pg_class owner ON owner.reltoastrelid = coalesce(x.indrelid, c.oid)
         WHERE c.relkind IN ('r', 'm', 'i', 't')
           AND ((n.nspname = 'public' AND c.relname <> 'atom_site' AND x.indrelid IS DISTINCT FROM 'atom_site'::regclass)
                -- long values (the 2D drawings) live in their table's TOAST table
                OR (n.nspname = 'pg_toast' AND owner.relnamespace = 'public'::regnamespace AND owner.relname <> 'atom_site'))
         ORDER BY c.relkind <> 'i', pg_relation_size(c.oid), c.relname
    LOOP
        PERFORM pg_prewarm(r.oid, 'read');
        done := done + pg_relation_size(r.oid);
        RAISE NOTICE '% %: % read, % min', CASE r.relkind WHEN 'i' THEN 'index' WHEN 't' THEN 'long values' ELSE 'table' END,
            r.relname, pg_size_pretty(done), round(extract(epoch FROM clock_timestamp() - started) / 60, 1);
    END LOOP;
END $$;
