// Plain text only: no HTML, no em dashes. help.test.js checks every key is used.

// Said in a section and again on the result cards (26.7): one wording for both.
const NTC_STEP = "Each step from one nucleotide to the next gets an NtC class from DNATCO, such as AA00.";
const CONFAL = "The confal score (0 to 100) says how well the steps fit their classes; the percentile ranks it against other structures.";
const NAPASCO = "NAPASCO scores each pair from 0 to 100. The entry's score brings all its pairs together, leaving out the lowest and highest 5%.";

export default {
    // Result cards, the ? beside a score
    "confal-score": `${NTC_STEP} ${CONFAL}`,
    "napasco-g": NAPASCO,

    // Structure page, Overview
    "overview": "What the entry is: its title, how it was solved, when it was deposited, at what resolution, by whom and in which paper, what it is made of, and its size in chains, residues, nucleotides and atoms. From the entry's own PDB record.",

    // Structure page, Molecules
    "molecules": "Each polymer once, with the chains that are copies of it. Modelled is how many of its residues have coordinates, out of the full sequence; missing ones are in the sequence but not in the model. Numbering is the authors' own residue numbers, which can skip or start above 1. Link is the molecule in UniProt or another sequence database. Pick a missing part to see in Views where it would be.",

    // Structure page, Modified nucleotides
    "modified-nucleotides": "Nucleotides chemically changed from A, C, G, U or T, such as PSU (pseudouridine) or 2MG (N2-methylguanosine). One row per kind in each chain, with every position it occupies, in the authors' numbering.",

    // Structure page, Ligands
    "ligands": "Small molecules bound in the structure: ions, cofactors, drugs and sugars. Count is how many copies the entry holds. Each code links to its page at RCSB. Water is left out.",

    // Structure page, Sources
    "sources": "Where each molecule came from. Organism is where the sequence comes from, Taxonomy ID its number in NCBI Taxonomy, Produced in the host it was made in when expressed.",

    // Structure page, Base pairs
    "base-pairs": `Every base pair in the first model, named in the Leontis–Westhof scheme by NApair: c or t for cis or trans, then the two edges that touch (W Watson–Crick, H Hoogsteen, S sugar). Pairs fall in four groups: cis Watson–Crick (cWW) A–U (A–T in DNA), cWW G–C, cWW G–U, and Others, which holds every other pair and is broken down by family. A modified base counts as the base it came from. The picture shows biological assembly 1: the molecule as it works in the cell, as the depositors define it in the file. The asymmetric unit is what the file itself holds, which can be several copies of the molecule, or half of one that symmetry completes; the counts are always those of the file. Pairs that cross others are drawn under the line, so the main structure above reads clearly, like a tRNA's cloverleaf. ${NAPASCO} Each pair is rated preferred, of concern, or not applicable when it has no score. A pair can be rated more than once, so the ratings may not add up to the number of pairs. When an entry has several models, each gets its own score, and the one shown on this page is highlighted. In the table, Class is the family with its two bases; point at it for the sub-class. RMSD shows how far the pair is from the closest pair in a curated reference set, named under Nearest curated pair. Pick a count, such as cWW G–C, and its pairs light up in the 1D and 2D.`,

    // Structure page, Views (1D, 2D, 3D)
    "views": "Three ways to look at the nucleic acids; pick one and it opens below. 1D is the sequence with every base pair in layered dot-bracket notation: one row per Leontis-Westhof family, brackets of a deeper kind where pairs cross, & between strands. WC holds the Watson-Crick pairs (A–U, G–C, A–T), cWW the other cis Watson-Crick pairs such as G–U. A lower-case letter is a modified nucleotide. Point at or tap a nucleotide to see what it pairs with. The Sequence map adds the backbone steps and more strands. 2D is the secondary structure of one chain, drawn by R2DT from this entry's own base pairs (NApair). Where pairs cross, the shortest canonical pairs form the main helices and the pairs crossing them are drawn as pseudoknots. The lines take the colours of the Base pairs section; tick a group to show or hide it, zoom with − and +, and drag to move. Colour pairs by NAPASCO paints each line by its score, in shades of red; grey means no score. 3D opens the model in Moorhen: it is downloaded and its base pairs are annotated in your browser. Linked view shows the 1D and 2D together: point at or tap a nucleotide in one and it lights up, with its partners, in the other. Full screen gives them the room of the page; Back or Esc returns. The 3D will join the linked view later.",

    // Structure page, Sequence map
    "sequence-map": "Every nucleotide on one ruler: a bar for the step to the next one (its NtC in DNATCO's colours, 5′ half and 3′ half; height its confal score), the sequence, then every base pair in bracket rows, one row per Leontis–Westhof family. Colour pairs by NAPASCO paints the brackets by their score instead of their type. Point at a column, or tap it, to see its pairs and step. How to read the map explains the rows. Zoom with − and +; Fit puts every column on screen and Letters makes them wide enough to read. When the map is wider than the page, the strip above it shows where you are: click or drag it to move. Full screen gives the map the whole window, with a list of every strand to tick and go › to jump to each; Back or Esc returns.",

    // Structure page, Same sequence
    "same-sequence": "Every chain in NA3DB with exactly this sequence, letter for letter (plain A, C, G, T or U only). Compare any two: their base pairs, the backbone shape of each step and the chemistry of each nucleotide, position by position. A nucleotide one of them does not model is never counted as a difference.",

    // Structure page, Conformation
    "conformation": `${NTC_STEP} Similar classes form a CANA class, such as AAA (A-form), and the list groups them that way. Each NtC is drawn in DNATCO's colours, one for each half of the step; How the colours work has the key. ${CONFAL} Steps DNATCO could not class (NANT) are counted last. Show all steps lists every step with its NtC, CANA class, confal, RMSD and closest NtC. Pick an NtC, a shape, or a step in the list, and it lights up in the 1D and 2D in its colours.`,

    // Structure page, Citations
    "citations": "The paper the depositors name for this structure, the one to cite. Save reference gives a file for EndNote, Zotero, Mendeley (.ris) or LaTeX (.bib); Copy gives it as one line of text. Taken from the publisher's record (Crossref) and PubMed, checked against each other and the PDB: full author names, journal, issue, pages, abstract and keywords. An entry not yet in a paper is saved as unpublished work, linked to its PDB entry.",

    // Structure page, Links and downloads
    "links": "This entry elsewhere, and its data as files.",

    // Report page, "Why three tables?"
    "report-tables": "A structure holds many molecules and ligands. In a single table, its title and paper would repeat on every line and counts would go wrong. So each table has one kind of row, and Entry ID links them, ready to join in Excel, R or pandas.",
};
