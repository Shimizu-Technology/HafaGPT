# Repairs to the bundled Revised dictionary

The live dictionary is a file in this repository,
`api/dictionary_data/revised_and_updated_chamorro_dictionary.json`. No database is involved.

## Where the file came from

It matches the output of the public scraper `schyuler/Chamorro-Dictionary-Scraper` (May 2025), which
read the Natibu Marianas pages. On 2026-12-31 all 10,350 of our headwords matched the site's letter
pages. This identifies the copy; it does not grant permission. The permission ledger still lists the
snapshot as `provenance_unresolved`, and that question covers the text already live.

## What the scraper lost

- It kept one entry per headword, so a word with two entries kept only the last (280 headwords).
- It skipped the paragraph that adds another use, such as the verb use of a noun (877 headwords).
- It cut a meaning off at an italic word, removed apostrophes, and kept editors' notes.

Together, 1,157 headwords are missing at least one meaning.

## What we do about it

The file is unchanged, so record IDs, saved cards and links keep working. `api/api/dictionary_snapshot.py`
applies two small files when the dictionary loads:

- `language_content/dictionary_incomplete_headwords.json` lists the headwords with a lost meaning. It
  holds no text from the source. Those words link to the published dictionary, and they stay out of
  Today's word, category lists, flashcards, games and dictionary quizzes.
- `language_content/dictionary_repairs.json` holds cleaned headwords and meanings, each with its reason,
  and `supplied_meanings`: main meanings taken from the HåfaGPT vocabulary list or Chamoru.info, credited
  to that source. A word with a supplied meaning can be taught again.

Do not fill a lost meaning from the Natibu Marianas site until the permission ledger allows it.
A meaning whose only source we may not use stays marked. Pulan (moon) is one.

If you import a new snapshot, rebuild both files against it. The tests in
`tests/test_dictionary_snapshot_repairs.py` fail when a repair no longer matches a record.
