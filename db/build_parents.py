"""Parent bases for modified nucleotides that the PDB files do not name (UY1 -> U).

The PDB first: its Chemical Component Dictionary names a parent
(mon_nstd_parent_comp_id) for some codes. Where it is empty, NAKB's change
records (the data of nakb.org/modifiednt.html) give the standard base each code
is built on; on the 381 codes that also have a parent in the PDB files they
agree on 380. The PDB one-letter code is read too, as a check.

Input: one code per line as id|type|...|name (the query in README section 8).
Output: the SQL of a migration on stdout.
Run: python3 db/build_parents.py codes.txt > db/migrations/0NN_parent_bases_nakb.sql
"""
import json
import re
import sys
import urllib.request

NAKB = "https://rna.bgsu.edu/modified/modified_to_change_data.json"
RCSB = "https://data.rcsb.org/graphql"
AGENT = {"User-Agent": "na3db", "Content-Type": "application/json"}


def _get(url: str, body: dict | None = None):
    data = json.dumps(body).encode() if body else None
    with urllib.request.urlopen(urllib.request.Request(url, data, AGENT), timeout=120) as r:
        return json.load(r)


STANDARD = {"A", "C", "G", "U", "DA", "DC", "DG", "DT", "DU"}

# Read one by one (name and atoms) and left as N, where NAKB's single base is
# not the base: two nucleotides in one code (caps GTG, GP3; A1IF9 is ApppG;
# ZIV joins A and G; T2T and TT join two thymidines), and stand-ins for a step
# between two bases or for no base at all (8AZ and UEL mimic the adenosine to
# inosine step of ADAR; U7T is an imidazopurinone; D3N a perimidinone).
NOT_ONE_BASE = {"GTG", "GP3", "A1IF9", "ZIV", "T2T", "TT", "8AZ", "UEL", "U7T", "D3N"}


def _changed(nakb: dict, atom: str) -> bool:
    """True if NAKB has this base atom replaced or removed."""
    return any(c.get("parent_atom") == atom and c.get("change_location") == "base"
               and c.get("change_type") in ("removal", "replacement") for c in nakb.get("changes", []))


def parent_of(type_: str, name: str, nakb: dict | None, pdb_letter: str | None,
              pdb_parent: str | None = None, code: str = "") -> str | None:
    """The parent code (A, C, G, U, DA, DC, DG, DT, DU), or None to keep N."""
    if "," in (pdb_parent or "") or len(pdb_letter or "") > 1:
        return None  # two nucleotides in one code (WUH, a thymine dimer: TT; 05A: DT,DT)
    if pdb_parent in STANDARD:
        return pdb_parent
    bases = (nakb or {}).get("standard_base") or []
    if len(bases) != 1 or code in NOT_ONE_BASE:
        return None  # not a nucleotide to NAKB, or read by hand above
    # Two or more base atoms gone: an abasic sugar (3DR) or a stand-in like
    # 3-nitropyrrole, not that base.
    gone = [c for c in nakb.get("changes", []) if c.get("change_type") == "removal"
            and c.get("change_location") == "base" and c.get("parent_element") != "H"]
    if len(gone) >= 2:
        return None
    base = bases[0]
    letter = base[-1]
    # The ring nitrogen in the middle of the Watson-Crick edge (N1 of a purine,
    # N3 of a pyrimidine) made a carbon or taken away: the base cannot pair as
    # its parent does. These are shape mimics (difluorotoluene DFT, pyrene PYP,
    # 1-deazaadenosine 1DP, Hirao's Ds 91N). The other edges may change: 3-deaza
    # and 7-deaza purines keep their parent.
    if _changed(nakb, "N1" if letter in "AG" else "N3"):
        return None
    if pdb_letter in ("A", "C", "G", "T", "U") and {pdb_letter, letter} <= {"T", "U"}:
        letter = pdb_letter
    # NAKB writes DT for every deoxy pyrimidine-2,4-dione; a uridine without the
    # 5-methyl is U, and an RNA residue is never T.
    elif letter == "T" and (re.search(r"URIDIN", name, re.I) and not re.search(r"THYMID|5-METHYL", name, re.I)
                            or "RNA" in type_):
        letter = "U"
    # A pyrimidine joined to the sugar by a carbon (N1 made a carbon) is a
    # pseudouridine when it is U. Other C-linked pyrimidines are made-up bases
    # (Benner's Z 1W5, pyridines DRP, quinazolinones): not C or T.
    if letter in "CT" and _changed(nakb, "N1"):
        return None
    deoxy = base.startswith("D") and "RNA" not in type_
    return ("D" if deoxy else "") + letter


def main(path: str) -> None:
    rows = [line.rstrip("\n").split("|") for line in open(path) if line.strip()]
    nakb = _get(NAKB)
    ids = [r[0] for r in rows]
    pdb = {}
    for i in range(0, len(ids), 100):
        q = ("{ chem_comps(comp_ids:%s) { chem_comp { id one_letter_code mon_nstd_parent_comp_id } } }"
             % json.dumps(ids[i:i + 100]))
        for c in _get(RCSB, {"query": q})["data"]["chem_comps"]:
            if c:
                cc = c["chem_comp"]
                if isinstance(cc["mon_nstd_parent_comp_id"], list):
                    cc["mon_nstd_parent_comp_id"] = ",".join(cc["mon_nstd_parent_comp_id"])
                pdb[cc["id"]] = cc
    found = [(r[0], p) for r in rows
             if (p := parent_of(r[1], r[-1], nakb.get(r[0]), (pdb.get(r[0]) or {}).get("one_letter_code"),
                                (pdb.get(r[0]) or {}).get("mon_nstd_parent_comp_id"), r[0]))]
    print(HEAD % (len(found), len(rows)))
    print("UPDATE chem_comp c SET parent_comp_id = v.parent\n  FROM (VALUES")
    print(",\n".join(f"    ('{code}', '{par}')" for code, par in sorted(found)))
    print("  ) AS v(id, parent)\n WHERE c.id = v.id AND c.parent_comp_id IS NULL;")
    print(TAIL)
    print(f"-- {len(found)} of {len(rows)} codes", file=sys.stderr)


HEAD = """-- Parent bases for the modified nucleotides the PDB files do not name.
--
-- Migration 014 and the loader take a parent only from pdbx_struct_mod_residue,
-- read from the 1,489. On the full archive 444 codes in nucleic-acid chains had
-- none, so 5,225 residues showed as N (UY1, 2'-O-methylpseudouridine, in 109
-- entries). Made by db/build_parents.py: the PDB Chemical Component Dictionary's
-- parent where it has one, else NAKB's change records, checked against the PDB
-- one-letter code: %d of %d codes get a parent. Left as N: abasic
-- sugars (two or more base atoms gone), shape mimics that lost the middle
-- nitrogen of the Watson-Crick edge (difluorotoluene, pyrene, 1-deazaadenine),
-- made-up C-linked pyrimidines, two nucleotides in one code (thymine dimers,
-- caps), linkers, amino acids. load_cif.py reads these values too (KNOWN_PARENTS).
"""

TAIL = """
-- A DNA or RNA residue with a parent is a modified nucleotide, also where the
-- file left mon_nstd_flag empty (UY1, LCC, CM0): shown in lower case, and found
-- by "Modified nucleotides". load_cif.py does the same when it sets a parent.
UPDATE chem_comp SET mon_nstd_flag = 'n'
 WHERE parent_comp_id IS NOT NULL
   AND coalesce(mon_nstd_flag, '') NOT IN ('n', 'y')
   AND type ~* '(DNA|RNA) linking';

-- The stored flag of migration 010, recomputed.
UPDATE entry e SET has_nonstandard_residue = EXISTS (
    SELECT 1 FROM entity_poly_seq eps
    JOIN entity_poly ep ON ep.entry_id = eps.entry_id AND ep.entity_id = eps.entity_id
    JOIN chem_comp cc ON cc.id = eps.mon_id
    WHERE eps.entry_id = e.id
      AND ep.type ILIKE '%nucleotide%'
      AND cc.mon_nstd_flag = 'n'
);

ANALYZE chem_comp;
ANALYZE entry;"""


if __name__ == "__main__":
    main(sys.argv[1])
