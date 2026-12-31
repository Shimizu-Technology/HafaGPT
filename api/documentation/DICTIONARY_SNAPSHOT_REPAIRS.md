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

- It split records at every full stop and moved italic text out of a meaning. A Chamorro example could
  land in the meaning field, and a meaning could stop mid-phrase (109 records).

Together, 1,157 headwords are missing at least one meaning. Another 25 show it in the record itself:
a numbered sense is missing, or it was too damaged to show.

## What we do about it

The file is unchanged, so record IDs, saved cards and links keep working. `api/api/dictionary_snapshot.py`
applies two small files when the dictionary loads:

- `language_content/dictionary_incomplete_headwords.json` lists the headwords with a lost meaning. It
  holds no text from the source. Those words link to the published dictionary, and they stay out of
  Today's word, category lists, flashcards, games and dictionary quizzes.
- `language_content/dictionary_repairs.json` holds cleaned headwords and meanings, each with its reason,
  and `supplied_meanings`: main meanings taken from the HåfaGPT vocabulary list or Chamoru.info, credited
  to that source. A word with a supplied meaning can be taught again.

  It also holds:
  - `doubts`: a doubt the dictionary's editors wrote ("not sure", "TBD?"), in words for a learner. The
    word page shows it, and the word is not used in practice.
  - `evidence` on a corrected fact, such as Agat being in the south. The word page names it first.
  - `reference_definitions`: the same corrections for the bundled Chamoru.info dictionary.
  - `left_out`: a sense too damaged to show. The word is marked as having other meanings.

A cut meaning is completed only from the same record. If the record doesn't hold the rest, the sense is
left out. `meaning_fault()` describes the damage we look for (a Chamorro sentence, a meaning that stops
mid-phrase, an open bracket, an editor's note). A test runs it over every meaning of all 10,350 entries.

Do not fill a lost meaning from the Natibu Marianas site until the permission ledger allows it.
A meaning whose only source we may not use stays marked. Pulan (moon) is one.

If you import a new snapshot, rebuild both files, `web/src/test/wordleTopics.json` and `web/src/test/topicCards.json` against it.
Then run `PYTHONPATH=. python scripts/build_guided_answers.py --write` from `api/`, which rebuilds the
answers the hand-written quizzes take (`web/src/data/guidedAnswers.json`). The tests in
`tests/test_dictionary_snapshot_repairs.py` fail when a repair no longer matches a record.
