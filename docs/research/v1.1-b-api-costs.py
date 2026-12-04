"""Reproduce the 2026-10-25 budget comparison; no network or model requests."""
from decimal import Decimal
import json

RATES = {
    "gpt-6-luna": ("0.10", "0.50"),
    "gemini-3.1-flash-lite": ("0.25", "1.50"),
    "claude-haiku-5-5": ("0.10", "0.50"),
    "gpt-6.1-sol": ("2.00", "10.00"),
}


def estimate(model, input_tokens, output_tokens):
    input_rate, output_rate = map(Decimal, RATES[model])
    return (input_rate * input_tokens + output_rate * output_tokens) / 1_000_000


def main():
    # Synthetic budgeting units, not tokenizer measurements or real inference results.
    assert estimate("gpt-6-luna", 3000, 1000) == Decimal("0.0008")
    assert estimate("gpt-6-luna", 5000, 1000) == Decimal("0.001")
    rows = []
    for model, (input_rate, output_rate) in RATES.items():
        text = estimate(model, 3000, 1000)
        image = estimate(model, 5000, 1000)
        rows.append({
            "model": model,
            "standard_input_usd_per_million": input_rate,
            "standard_output_usd_per_million": output_rate,
            "text_request_usd": str(text),
            "image_request_usd": str(image),
            "100_requests_80_text_20_image_usd": str(80 * text + 20 * image),
            "1000_requests_800_text_200_image_usd": str(800 * text + 200 * image),
        })
    print(json.dumps({
        "as_of": "2026-10-25",
        "currency": "USD",
        "estimate_only": True,
        "actual_inference_requests": 0,
        "text_input_tokens": 3000,
        "image_total_input_tokens": 5000,
        "billable_output_tokens": 1000,
        "excludes": ["tax", "FX", "retries", "tools", "cache", "additional_reasoning_tokens"],
        "tokenizer_counts_are_not_equal_across_providers": True,
        "rows": rows,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
