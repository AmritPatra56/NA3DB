-- 029: the Assigned NtC search finds its steps by class (20.12).
--
-- With only (entry_id) the search read all 14.6 million steps, about 460 for each entry, and
-- hit the 15 s limit on live (BB00). The filter now asks for the start of a class
-- (assigned_ntc LIKE 'BB00%'); varchar_pattern_ops lets an index answer that whatever the
-- database's collation. Two orders, because Postgres picks by how common the class is:
--   a common class (BB00, AA): each entry is checked inside (entry_id, assigned_ntc) alone;
--   a rare class (OP31): its few steps are read from (assigned_ntc, entry_id).
-- On the 1,489 entries BB00 went from 98 ms to 5 ms, OP31 to 0.6 ms.
-- Reads go on while they build; only loading new entries waits.

CREATE INDEX idx_ntcss_entry_class
    ON ndb_struct_ntc_step_summary (entry_id, assigned_ntc varchar_pattern_ops);

CREATE INDEX idx_ntcss_class_entry
    ON ndb_struct_ntc_step_summary (assigned_ntc varchar_pattern_ops, entry_id);
