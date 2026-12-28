# Writes the `description` field for translators in translators.json.
# By default only translators without a description are generated.
# Output is written to translators.staging.json so you can diff before committing.
#
# Setup: see "Python environment" in README.md. Model settings: generation.py.
#
# Run:
#   python generate_descriptions.py                # missing descriptions only
#   python generate_descriptions.py --redo fagles  # rewrite specific ones
#   python generate_descriptions.py --redo-all     # rewrite all of them
#   Add --dry-run to list the work, or --limit 3 to try a few first.

import argparse
import os
import sys

from generation import add_arguments, check_keys, load_json, run, save_json

INPUT_FILE = "translators.json"
PASSAGES_FILE = "passages.json"
OUTPUT_FILE = "translators.staging.json"
BATCH_FILE = "translators.batch.json"

SYSTEM_PROMPT = (
    "You are a comparative-literature reviewer helping a general reader choose "
    "between English translations of Homer's Iliad. You write in plain, direct "
    "prose — never poetic, never academic."
)

PROMPT_TEMPLATE = """Write one paragraph (~120 words) describing this English translation of the Iliad for a reader deciding which version to read.

Translator: {name}
Year: {year}
Tags: {tags}

Five passages from this translation, each shown alongside the Greek original:

{passages_block}

Cover:
- verse form, rhythm, line length (or prose, if prose)
- diction: archaic vs. modern, plain vs. ornamented
- how the translator handles the gap between Greek and English — point to a specific choice visible in one of the passages above
- who this translation suits

You may include brief, relevant background about the translator (era, training, stated approach, reception) where you are confident. If you are not certain of a fact, omit it. Do not invent biographical or reception detail.

Rules:
- Quote the translations word for word, including punctuation. Never join separate phrases into one quotation.
- The passages are excerpts that start and stop at different points in the Greek. Never say the translation omits, cuts, or drops something because it is missing before or after the excerpt.
- Before saying a word, question, or image was added, check that the Greek has no equivalent.
- Check every book number, speaker, and line count against the passages before stating it.
- State a translator's aims only if they published them. Otherwise describe what the passages show.
- Plain text only, no Markdown or italics.
- Return only the paragraph, with no heading or preamble.
- Ground stylistic claims in the passages shown.
- One paragraph, around 120 words. Plain prose.
- No hedging ("perhaps", "arguably"), no concluding summary sentence.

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


def build_passages_block(translator_quotes, passages):
    blocks = []
    for passage_name, passage in passages.items():
        quote = translator_quotes.get(passage_name, "").strip()
        if not quote:
            continue
        greek = passage.get("greek", "").strip() or "(Greek not yet provided)"
        blocks.append(
            f"Passage: {passage_name} (Iliad {passage['lines']})\n"
            f"Greek:\n{greek}\n\n"
            f"Translation:\n{quote}"
        )
    return "\n\n---\n\n".join(blocks)


def build_prompt(data, passages_block):
    return PROMPT_TEMPLATE.format(
        name=data["translator"],
        year=data.get("year", "unknown"),
        tags=", ".join(data.get("tags", [])) or "none",
        passages_block=passages_block,
    )


def main():
    parser = argparse.ArgumentParser()
    add_arguments(parser)
    args = parser.parse_args()

    output = load_json(INPUT_FILE)
    passages = load_json(PASSAGES_FILE)
    check_keys(args.redo, output)

    # Keep descriptions from an earlier run that haven't been moved over yet.
    if os.path.exists(OUTPUT_FILE):
        for key, data in load_json(OUTPUT_FILE).items():
            if key in output and data.get("description"):
                output[key]["description"] = data["description"]

    prompts = {}
    for key, data in output.items():
        if data.get("description") and not args.redo_all and key not in args.redo:
            continue
        passages_block = build_passages_block(data.get("quotes", {}), passages)
        if not passages_block:
            print(f"Skipping {key}: no passages in {INPUT_FILE}.")
            continue
        prompts[key] = build_prompt(data, passages_block)
    prompts = dict(list(prompts.items())[: args.limit])

    print(f"{len(prompts)} descriptions to generate with {args.model}.")
    if args.dry_run:
        print("\n".join(prompts))
        return
    if not prompts:
        return

    def save(key, text):
        output[key]["description"] = text
        save_json(OUTPUT_FILE, output)

    failed = run(prompts, SYSTEM_PROMPT, args, save, BATCH_FILE)
    print(f"Done. Review {OUTPUT_FILE} and move it over {INPUT_FILE} when satisfied.")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
