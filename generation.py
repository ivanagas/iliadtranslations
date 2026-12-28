# Shared by generate_descriptions.py and generate_comparisons.py:
# model settings, the API call, and running many calls at once.

import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import anthropic
from dotenv import load_dotenv

MODEL = "claude-sonnet-5-6"
EFFORT = "medium"
# Thinking counts towards this as well as the text, so leave plenty of room.
MAX_TOKENS = 16000
WORKERS = 4

# USD per million tokens (input, output), used to print what a run cost.
# https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {
    "claude-sonnet-5-6": (2.00, 10.00),
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-opus-5-6": (4.00, 20.00),
}


class IncompleteResponse(Exception):
    """The API answered, but not with a finished piece of text."""


# Problems with a single request. Anything else (bad key, unknown model, no
# credit) would fail every request, so it stops the run.
SKIPPABLE_ERRORS = (
    IncompleteResponse,
    anthropic.RateLimitError,
    anthropic.InternalServerError,
    anthropic.APIConnectionError,
)


def add_arguments(parser):
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--redo",
        nargs="+",
        metavar="KEY",
        default=[],
        help="regenerate existing text for these translators.json keys",
    )
    group.add_argument(
        "--redo-all", action="store_true", help="regenerate everything"
    )
    parser.add_argument("--limit", type=int, help="generate at most this many")
    parser.add_argument(
        "--model",
        default=MODEL,
        help=f"a Claude model, or an OpenRouter one such as qwen/qwen4-max "
        f"(default: {MODEL})",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="list what would be generated without calling the API",
    )


def load_json(path):
    with open(path) as f:
        return json.load(f)


def save_json(path, data):
    with open(path, "w") as f:
        json.dump(data, f, indent=2)


def check_keys(keys, translators):
    unknown = [key for key in keys if key not in translators]
    if unknown:
        sys.exit(f"Not in translators.json: {', '.join(unknown)}")


def make_client(model):
    """OpenRouter names look like "maker/model". Everything else is Claude."""
    load_dotenv()
    if "/" not in model:
        return anthropic.Anthropic(max_retries=5)
    key = os.getenv("OPENROUTER_API_KEY")
    if not key:
        sys.exit("Add OPENROUTER_API_KEY to .env to use an OpenRouter model.")
    return anthropic.Anthropic(
        base_url="https://openrouter.ai/api", auth_token=key, max_retries=5
    )


def get_cost(model, usage):
    """The cost in USD, or None if it isn't known."""
    if model in PRICES:
        input_price, output_price = PRICES[model]
        tokens = usage.input_tokens * input_price + usage.output_tokens * output_price
        return tokens / 1e6
    # OpenRouter reports the cost of each request.
    return getattr(usage, "cost", None)


def generate_text(client, model, system, prompt):
    response = client.messages.create(
        model=model,
        max_tokens=MAX_TOKENS,
        output_config={"effort": EFFORT},
        system=system,
        messages=[{"role": "user", "content": prompt}],
    )
    if response.stop_reason != "end_turn":
        raise IncompleteResponse(f"stopped early: {response.stop_reason}")
    # The response can start with thinking blocks, so pick out the text.
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    if not text:
        raise IncompleteResponse("no text returned")
    return text, response.usage


def run(prompts, system, model, save):
    """Generate text for each {key: prompt}, calling save(key, text) in order.

    Returns the keys that failed.
    """
    client = make_client(model)

    def generate(item):
        key, prompt = item
        try:
            text, usage = generate_text(client, model, system, prompt)
            return key, text, usage, None
        except SKIPPABLE_ERRORS as error:
            return key, None, None, error

    failed = []
    input_tokens = output_tokens = 0
    costs = []
    with ThreadPoolExecutor(WORKERS) as pool:
        results = pool.map(generate, prompts.items())
        for index, (key, text, usage, error) in enumerate(results, start=1):
            if error:
                failed.append(key)
                print(f"[{index}/{len(prompts)}] {key} FAILED: {error}")
                continue
            save(key, text)
            input_tokens += usage.input_tokens
            output_tokens += usage.output_tokens
            costs.append(get_cost(model, usage))
            print(f"[{index}/{len(prompts)}] {key}")

    summary = f"{input_tokens:,} input and {output_tokens:,} output tokens"
    if costs and None not in costs:
        summary += f", about ${sum(costs):.4f}"
    print(f"Used {summary}.")
    if failed:
        print(f"{len(failed)} failed and were not saved: {', '.join(failed)}")
    return failed
