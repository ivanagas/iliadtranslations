# Shared by generate_descriptions.py and generate_comparisons.py:
# model settings, the API call, and running many calls at once.

import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import anthropic
from dotenv import load_dotenv

MODEL = "claude-sonnet-5-6"
EFFORT = "medium"
# Thinking counts towards this as well as the text, so leave plenty of room.
MAX_TOKENS = 16000
WORKERS = 4

# USD per million tokens (input, cached input, output), used to print what a run
# cost. https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {
    "claude-sonnet-5-6": (2.00, 0.10, 10.00),
    "claude-haiku-5-5": (0.10, 0.01, 0.50),
    "claude-opus-5-6": (4.00, 0.20, 20.00),
}
CACHE_WRITE_MULTIPLIER = 2  # for the one-hour cache
BATCH_DISCOUNT = 0.5
BATCH_POLL_SECONDS = 60
BATCH_SIZE = 100  # small enough to check the cost between batches


class IncompleteResponse(Exception):
    """The API answered, but not with a finished piece of text."""


# Problems with a single request. Anything else (bad key, unknown model, no
# credit) would fail every request, so it stops the run.
SKIPPABLE_ERRORS = (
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
        "--effort",
        default=EFFORT,
        choices=["low", "medium", "high", "xhigh", "max"],
        help=f"how much the model thinks before writing (default: {EFFORT})",
    )
    parser.add_argument(
        "--batch",
        action="store_true",
        help="half price, but results can take up to 24 hours (Claude only)",
    )
    parser.add_argument(
        "--max-cost",
        type=float,
        metavar="USD",
        help="with --batch, don't start a batch expected to pass this total",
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


def get_cost(model, usage, batch):
    """The cost in USD, or None if it isn't known."""
    if model not in PRICES:
        # OpenRouter reports the cost of each request.
        return getattr(usage, "cost", None)
    input_price, cached_price, output_price = PRICES[model]
    cost = (
        usage.input_tokens * input_price
        + (usage.cache_creation_input_tokens or 0)
        * input_price
        * CACHE_WRITE_MULTIPLIER
        + (usage.cache_read_input_tokens or 0) * cached_price
        + usage.output_tokens * output_price
    ) / 1e6
    return cost * BATCH_DISCOUNT if batch else cost


def build_request(model, effort, system, prompt):
    return {
        "model": model,
        "max_tokens": MAX_TOKENS,
        "output_config": {"effort": effort},
        # Shared by every request in a run, so later ones read it from the cache.
        "system": [
            {
                "type": "text",
                "text": system,
                "cache_control": {"type": "ephemeral", "ttl": "1h"},
            }
        ],
        "messages": [{"role": "user", "content": prompt}],
    }


def get_text(message):
    if message.stop_reason != "end_turn":
        raise IncompleteResponse(f"stopped early: {message.stop_reason}")
    # The response can start with thinking blocks, so pick out the text.
    text = "".join(b.text for b in message.content if b.type == "text").strip()
    if not text:
        raise IncompleteResponse("no text returned")
    return text


def generate_now(client, requests):
    """Yield (key, message, error) for each request, in order."""

    def generate(item):
        key, request = item
        try:
            return key, client.messages.create(**request), None
        except SKIPPABLE_ERRORS as error:
            return key, None, error

    items = list(requests.items())
    # Finish one request first so that the rest can use its cache.
    yield generate(items[0])
    with ThreadPoolExecutor(WORKERS) as pool:
        yield from pool.map(generate, items[1:])


def start_batch(client, requests, batch_file):
    batch = client.messages.batches.create(
        requests=[
            {"custom_id": key, "params": request}
            for key, request in requests.items()
        ]
    )
    # Saved so that an interrupted run picks up the same batch instead of
    # paying for a new one.
    save_json(batch_file, {"id": batch.id})
    print(f"Started batch {batch.id}. If this stops, run it again to resume.")


def finish_batch(client, batch_file):
    """Yield (key, message, error) for each request, once the batch is done."""
    batch_id = load_json(batch_file)["id"]
    while True:
        batch = client.messages.batches.retrieve(batch_id)
        if batch.processing_status == "ended":
            break
        print(f"{batch.request_counts.processing} still processing...", flush=True)
        time.sleep(BATCH_POLL_SECONDS)

    for response in client.messages.batches.results(batch_id):
        key, result = response.custom_id, response.result
        if result.type == "succeeded":
            yield key, result.message, None
        else:
            detail = result.error.error.message if result.type == "errored" else ""
            yield key, None, f"{result.type} {detail}".strip()
    os.remove(batch_file)


class Run:
    """Saves each text as it arrives and adds up what the run used."""

    def __init__(self, model, save):
        self.model = model
        self.save = save
        self.done = []
        self.failed = []
        self.costs = []
        self.input_tokens = self.cached_tokens = self.output_tokens = 0

    def record(self, results, batch=False):
        for key, message, error in results:
            if message:
                # Incomplete responses are paid for too, so count every message.
                usage = message.usage
                self.input_tokens += usage.input_tokens
                self.input_tokens += usage.cache_creation_input_tokens or 0
                self.cached_tokens += usage.cache_read_input_tokens or 0
                self.output_tokens += usage.output_tokens
                self.costs.append(get_cost(self.model, usage, batch))
                try:
                    self.save(key, get_text(message))
                except IncompleteResponse as incomplete:
                    error = incomplete
            self.done.append(key)
            if error:
                self.failed.append(key)
                print(f"[{len(self.done)}] {key} FAILED: {error}")
            else:
                print(f"[{len(self.done)}] {key}")

    def print_usage(self):
        summary = (
            f"{self.input_tokens:,} input, {self.cached_tokens:,} cached input and "
            f"{self.output_tokens:,} output tokens"
        )
        if self.costs and None not in self.costs:
            summary += f", about ${sum(self.costs):.4f}"
        print(f"Used {summary}.", flush=True)


def run_batches(client, requests, batch_file, progress, max_cost):
    if os.path.exists(batch_file):
        print(f"Picking up the batch in {batch_file}.")
        progress.record(finish_batch(client, batch_file), batch=True)
        progress.print_usage()

    batch_cost = 0
    while True:
        left = [key for key in requests if key not in progress.done]
        if not left:
            return
        spent = sum(progress.costs)
        if max_cost is not None and spent + batch_cost > max_cost:
            print(f"Stopped before ${max_cost:.2f}, with {len(left)} left to do.")
            return
        first, *rest = left[:BATCH_SIZE]
        # Requests in a batch run at the same time, so send one ahead of it to
        # fill the cache. Otherwise each could pay to write the cache itself.
        progress.record(generate_now(client, {first: requests[first]}))
        if first in progress.failed:
            print("Stopped because the request before the batch failed.")
            return
        if rest:
            start_batch(client, {key: requests[key] for key in rest}, batch_file)
            progress.record(finish_batch(client, batch_file), batch=True)
        batch_cost = sum(progress.costs) - spent
        progress.print_usage()


def run(prompts, system, args, save, batch_file):
    """Generate text for each {key: prompt}, calling save(key, text) for each.

    Returns the keys that failed.
    """
    if args.batch and args.model not in PRICES:
        sys.exit("--batch only works with the Claude models in PRICES.")
    if args.max_cost is not None and not args.batch:
        sys.exit("--max-cost only works with --batch.")
    client = make_client(args.model)
    requests = {
        key: build_request(args.model, args.effort, system, prompt)
        for key, prompt in prompts.items()
    }
    progress = Run(args.model, save)
    if args.batch:
        run_batches(client, requests, batch_file, progress, args.max_cost)
    else:
        progress.record(generate_now(client, requests))
        progress.print_usage()

    failed = progress.failed
    if failed:
        print(f"{len(failed)} failed and were not saved: {', '.join(failed)}")
    return failed
