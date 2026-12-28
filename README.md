## Getting Started

First, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Add reviews and essays

Add them to `reviews.json`, and they show up on the details pages. Put each translator's key in `translations`; one review can cover several. `author` and `note` are optional.

## Page sources

`page_sources.json` says where each passage is printed: the page number, a link that opens the scan at that page, and a screenshot of the page in `page-scans/`. The details pages show the links. The screenshots are kept as proof and aren't shown on the site.

- `books`: scans of the whole book. `volume` is set when there is more than one.
- `edition`: set when the scan is of a later printing than the translation's `year`.
- `quotedIn`: set when the page is from another work that quotes the passage, not from the book.
- Web editions have a `url` with no `page` or `image`.

## Python environment

The scripts use the Anthropic SDK. Set up:

```bash
uv venv env --python 3.11
source env/bin/activate
uv pip install anthropic python-dotenv
```

Then add your key to `.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

## Add a new translation

1. Activate the virtual environment: `source env/bin/activate`
2. Edit `add_translator.py` and set `name = "<Translator Name>"`.
3. Run `python add_translator.py`. It scaffolds an entry in `new_translators.json`.
4. Diff against `translators.json` and copy over when satisfied.
5. Fill in `year`, `tags`, `meter`, `odyssey`, and `links` by hand. The homepage filters use these:
   - `tags`: `verse` and/or `prose`, plus `free` if it can be read online
   - `meter`: for verse only. Use `Blank verse`, `Hexameter`, `Rhymed couplets` (including fourteeners), or `Loose or free verse`. A new value becomes its own filter.
   - `odyssey`: `true` if the translator also published an Odyssey
   - `passageNote`: optional. Explains the wide mid-line gap in a translation's verse, and shows under its passages. Type the gap as two em spaces (`\u2003\u2003`).
6. Add the five passages by searching the translation for:
   - Book 1, intro (lines 1-14)
   - Book 5, Athena to Diomedes about Tydeus (line ~800)
   - Book 6, the leaves simile (line ~145)
   - Book 9, two fates / glory speech (line ~410)
   - Book 21, Achilles to Lycaon (line ~99)
7. Run `python generate_descriptions.py` to write descriptions for translators that don't have one.
8. Run `python generate_comparisons.py` to write the pairs missing from `comparisons.json`. Each new translator is compared with every other one, so use `--dry-run` to see how many that is, and `--limit 3` to check a few first.
9. Both scripts write to `*.staging.json` files and print what the run cost. Diff against the live JSON, then move the staging file over it when satisfied (`mv comparisons.staging.json comparisons.json`). Text in a staging file takes precedence over the live file on the next run, so don't leave an old one around. If a run is interrupted, run the same command again to generate what is still missing.
10. Commit.

## Regenerate descriptions and comparisons

Both scripts take the same options:

- `--redo fagles pope` rewrites the text for those translators, for example after fixing a passage.
- `--redo-all` rewrites everything.
- `--batch` costs half as much, but results can take up to 24 hours. If it stops while waiting, run the same command again to pick up the same batch. Requests go in batches of 100, and the total cost is printed after each.
- `--max-cost 5` stops `--batch` before a batch that would probably take the run past $5. It counts only the current run, and it is an estimate, so leave some room.
- `--effort low` makes the model think less, which is cheaper. The default is `medium`.
- `--skip-new-pairs` (comparisons only) skips pairs where neither translator has a comparison on the site yet, which saves money after adding many at once.
- `--model claude-haiku-5-5` uses a different model for one run. The default model is set in `generation.py`. For a model on [OpenRouter](https://openrouter.ai/models), add `OPENROUTER_API_KEY` to `.env` and use its full name, such as `--model qwen/qwen4-max`.

The Greek passages used as context for both scripts live in `passages.json`.
