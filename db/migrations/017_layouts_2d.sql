-- 2D layouts: where R2DT draws each residue of an RNA chain.
--
-- Made by db/make_layouts_2d.py (R2DT run with our own base pairs), loaded by
-- db/load_layouts_2d.py. One row per chain that R2DT could draw; a chain with
-- no row has no diagram (DNA, no pairs inside the chain, too short, or R2DT
-- left out residues we could not place).
--
--   layout  the R2DT template or method that drew it (e.g. "R2R", "B_Val")
--   r2dt    the R2DT version and image, so a redraw can be told apart
--   points  [[label_seq_id, x, y], ...] in drawing order, x and y from 0
--
-- Not our own mmCIF category, so it keys on entry + label asym_id and hangs
-- off entry only: --reload (delete the entry) removes it, and the loader is
-- run again after.

create table layout_2d (
    entry_id  varchar(20) not null,
    asym_id   varchar(20) not null,
    layout    text        not null,
    r2dt      text        not null,
    width     real        not null,
    height    real        not null,
    points    jsonb       not null,
    primary key (entry_id, asym_id),
    constraint fk_layout_2d_entry foreign key (entry_id) references entry (id) on delete cascade
);
