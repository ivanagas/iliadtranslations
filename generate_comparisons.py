# Writes the comparison for every pair of translators in translators.json.
# By default only pairs missing from comparisons.json are generated.
# Output is written to comparisons.staging.json so you can diff before committing.
#
# Setup: see "Python environment" in README.md. Model settings: generation.py.
#
# Run:
#   python generate_comparisons.py                # missing pairs only
#   python generate_comparisons.py --redo fagles  # rewrite every pair with Fagles
#   python generate_comparisons.py --redo-all     # rewrite all of them
#   Add --dry-run to list the work, or --limit 3 to try a few first.
#   Add --batch for half price, with results in up to 24 hours.

import argparse
import os
import sys
from itertools import combinations

from generation import add_arguments, check_keys, load_json, run, save_json

TRANSLATORS_FILE = "translators.json"
PASSAGES_FILE = "passages.json"
LIVE_FILE = "comparisons.json"
OUTPUT_FILE = "comparisons.staging.json"
BATCH_FILE = "comparisons.batch.json"

SYSTEM_PROMPT = (
    "You are a comparative-literature reviewer helping a general reader choose "
    "between English translations of Homer's Iliad. You write in plain, direct "
    "prose — never poetic, never academic. You never declare one translation "
    "better than another."
)

# Every request starts with the same instructions and Greek, which are cached so
# only the first request pays full price for them. Keep anything that changes
# from pair to pair in PROMPT_TEMPLATE.
INSTRUCTIONS = """You will be given two English translations of the Iliad, A and B. Compare them for a reader deciding between them. Below these instructions is the Greek original of each passage.

Write two paragraphs, ~120 words each.

Paragraph 1 — Form and diction: verse vs. prose, line length, register (archaic / contemporary / colloquial), rhythm. Cite at least one specific passage and quote a short phrase from each translation to illustrate.

Paragraph 2 — Approach to the Greek: what each translation prioritises (fidelity, readability, performance, scholarship) and what each gains and loses. Cite at least one specific passage.

You may include brief, relevant background about either translator (era, training, stated approach, reception) where you are confident. If you are not certain of a fact, omit it. Do not invent biographical or reception detail.

Rules:
- Neutral tone. Do not declare one better.
- Quote the translations word for word, including punctuation. Never join separate phrases into one quotation.
- The passages are excerpts that start and stop at different points in the Greek. Never say a translation omits, cuts, or drops something because it is missing before or after the excerpt.
- Before saying a word, question, or image was added, check that the Greek has no equivalent.
- Call the translations by their translators' names, never "Translation A" or "Translation B".
- Check every book number, speaker, and line count against the passages before stating it.
- State a translator's aims only if they published them. Otherwise describe what the passages show.
- Plain text only, no Markdown or italics.
- Return only the two paragraphs, with no heading or preamble.
- Ground stylistic claims in the passages.
- Two paragraphs, around 120 words each. Plain prose.
- No hedging, no concluding "in summary" sentence.

Voice rules. Avoid AI-generated patterns:
- No reframe. Do not reject one frame to assert another. Banned shapes: "not X but Y", "less X, more Y", "it is not about X, it is about Y", "where a literal version would give X, this gives Y", "while X may seem... it actually...". State the positive claim directly.
- No rule of three. If two qualities matter, name two. Do not pad to three for rhythm.
- No metaphor verbs for abstract work. Do not say a translation is carved out, distilled, crystallized, sharpened, stripped back, sanded down, woven, threaded, anchored, molded, stitched together, layered, surfaced, amplified, channeled. Use literal verbs: cuts, removes, adds, changes, shows, names, repeats.
- No analogies. No "like X", "as if", "functions as", "a lens for", "a bridge between", "the engine of".
- No bloated verbs. Use "is" and "has", not "serves as", "stands as", "marks a", "boasts a", "represents a", "offers a".
- Banned vocabulary: delve, realm, intricate, intricacies, crucial, pivotal, meticulous, vibrant, underscore, leverage, testament, highlight, emphasize, showcase, foster, holistic, accentuate, transformative, seamless, elevate, immersive, dynamic, captivate, interplay, robust, nuanced, resonant.
- No em dashes in your own sentences. Use commas, periods, colons, or parentheses. Keep any that appear inside a quotation.
- No dead transitions: furthermore, additionally, moreover, that said.
- Vary sentence length. Mix short and long."""

PROMPT_TEMPLATE = """Translation A: {name_a} ({year_a}; tags: {tags_a})
Translation B: {name_b} ({year_b}; tags: {tags_b})

{passages_block}"""


def build_system(passages):
    greek = "\n\n---\n\n".join(
        f"Passage: {name} (Iliad {passage['lines']})\n{passage['greek'].strip()}"
        for name, passage in passages.items()
    )
    return f"{SYSTEM_PROMPT}\n\n{INSTRUCTIONS}\n\nThe Greek passages:\n\n{greek}"


def build_passages_block(quotes_a, quotes_b, passages):
    blocks = []
    for name in passages:
        qa = quotes_a.get(name, "").strip()
        qb = quotes_b.get(name, "").strip()
        if qa and qb:
            blocks.append(f"Passage: {name}\n\nA:\n{qa}\n\nB:\n{qb}")
    return "\n\n---\n\n".join(blocks)


def build_prompt(data_a, data_b, passages_block):
    return PROMPT_TEMPLATE.format(
        name_a=data_a["translator"],
        year_a=data_a.get("year", "unknown"),
        tags_a=", ".join(data_a.get("tags", [])) or "none",
        name_b=data_b["translator"],
        year_b=data_b.get("year", "unknown"),
        tags_b=", ".join(data_b.get("tags", [])) or "none",
        passages_block=passages_block,
    )


def main():
    parser = argparse.ArgumentParser()
    add_arguments(parser)
    parser.add_argument(
        "--skip-new-pairs",
        action="store_true",
        help=f"skip pairs where neither translator is in {LIVE_FILE} yet",
    )
    args = parser.parse_args()

    translators = load_json(TRANSLATORS_FILE)
    passages = load_json(PASSAGES_FILE)
    output = load_json(LIVE_FILE)
    check_keys(args.redo, translators)
    published = {name for key in output for name in key.split("-vs-")}

    # Keep comparisons from an earlier run that haven't been moved over yet.
    if os.path.exists(OUTPUT_FILE):
        output.update(load_json(OUTPUT_FILE))

    prompts = {}
    for a, b in combinations(translators, 2):
        # Reuse the existing key if this pair was published the other way round.
        if f"{b}-vs-{a}" in output:
            a, b = b, a
        key = f"{a}-vs-{b}"
        redo = args.redo_all or a in args.redo or b in args.redo
        if key in output and not redo:
            continue
        if args.skip_new_pairs and not {a, b} & published:
            continue
        passages_block = build_passages_block(
            translators[a].get("quotes", {}),
            translators[b].get("quotes", {}),
            passages,
        )
        if not passages_block:
            print(f"Skipping {key}: no passages in common.")
            continue
        prompts[key] = build_prompt(translators[a], translators[b], passages_block)
    prompts = dict(list(prompts.items())[: args.limit])

    print(f"{len(prompts)} comparisons to generate with {args.model}.")
    if args.dry_run:
        print("\n".join(prompts))
        return
    if not prompts:
        return

    def save(key, text):
        a, b = key.split("-vs-")
        name = f"{a.capitalize()} vs {b.capitalize()}"
        output[key] = {"name": name, "description": text}
        save_json(OUTPUT_FILE, output)

    failed = run(prompts, build_system(passages), args, save, BATCH_FILE)
    print(f"Done. Review {OUTPUT_FILE} and move it over {LIVE_FILE} when satisfied.")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
