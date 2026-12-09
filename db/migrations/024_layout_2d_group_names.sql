-- 2D layouts: room for long group names (18.4).
--
-- A group drawn by make_group_layouts_2d.py is named by its chains joined with
-- "+" ("A+B", "A+A:2" for a crystal copy). Twenty characters is about five
-- chains, and large structures in the full archive can have more, so one long
-- name would stop the whole layout load. text has no limit and needs no rewrite.

alter table layout_2d alter column asym_id type text;
