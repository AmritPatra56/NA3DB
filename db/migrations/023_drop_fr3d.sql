-- Drop FR3D's base pairs (12.19). The professor decided NA3DB shows only NApair's pairs (Dec 4, 2026);
-- nothing reads these tables any more.
--
-- To bring them back: the tables as they were are in ~/Documents/1500_database/fr3d_backup/fr3d_tables.dump
-- (pg_restore), and the code that used them is at git tag fr3d-last (ea1a241).

DROP TABLE fr3d_base_pair_annotation;
DROP TABLE fr3d_base_pair_list;
