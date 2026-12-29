import { useState } from "react";
import type { Restaurant } from "./data";
import { Button } from "./components/ui/button";

export function validReview(url: string) {
  return (
    url.length <= 2048 &&
    /^https:\/\/(?:g\.page|maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.|maps\.|search\.|business\.)?google\.com\/(?:maps|local\/writereview))[/?][^\s\\]+$/i.test(
      url,
    )
  );
}

export function reviewFields(
  f: FormData,
  errors: Record<string, string>,
  r?: Restaurant,
) {
  const google_review_url =
    String(f.get("google_review_url") || "").trim() || null;
  const google_review_enabled = f.has("google_review_enabled");
  if (
    google_review_url ? !validReview(google_review_url) : google_review_enabled
  )
    errors.google_review_url =
      "Paste a secure Google Maps or Google review link.";
  return google_review_url || r?.google_review_url
    ? { google_review_url, google_review_enabled }
    : {};
}

export function ReviewSettings({
  r,
  error,
}: {
  r?: Restaurant;
  error?: string;
}) {
  const [url, setUrl] = useState(r?.google_review_url || "");
  const [enabled, toggle] = useState(!!r?.google_review_enabled);
  const [status, setStatus] = useState("");
  const valid = validReview(url.trim());
  const invalid = !valid && !!(url.trim() || error);
  const placeholder = "[Your Google review link]";
  const [draft, setDraft] = useState<string | null>(null);
  const template =
    "Hi! Thank you for visiting " +
    (r?.name || "us") +
    ". We hope you enjoyed your experience. If you have a moment, please share your honest feedback on Google: " +
    placeholder;
  const message = (draft ?? template).replaceAll(placeholder, () =>
    valid ? url.trim() : placeholder,
  );
  const missingLink = valid && !message.includes(url.trim());
  return (
    <section className="card space-y-3">
      <h2>Google reviews</h2>
      <label className="block">
        <input
          type="checkbox"
          name="google_review_enabled"
          checked={enabled}
          onChange={(e) => {
            if (!e.target.checked) setUrl(r?.google_review_url || "");
            toggle(e.target.checked);
            setStatus("");
          }}
        />{" "}
        Enable Google review requests
      </label>
      {enabled ? (
        <div className="space-y-3">
          <label className="block">
            Google review link *
            <input
              type="url"
              name="google_review_url"
              placeholder="https://g.page/r/…/review"
              maxLength={2048}
              aria-invalid={invalid}
              aria-describedby="review-help"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setStatus("");
              }}
            />
          </label>
          <p
            id="review-help"
            aria-live="polite"
            className={invalid ? "text-sm text-red-700" : "text-sm"}
          >
            {valid
              ? "Preview the link to check that it opens the right business."
              : invalid
                ? "This link isn’t a supported Google review link. Paste the review link from your Google Business Profile to enable copying."
                : "Paste the review link from your Google Business Profile to enable copying."}
          </p>
          <div className="flex gap-4 items-center flex-wrap">
            {valid && (
              <a
                className="inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold text-orange-800 hover:bg-orange-50"
                target="_blank"
                rel="noopener noreferrer"
                href={url.trim()}
              >
                Preview review link
              </a>
            )}
            {url && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  toggle(false);
                  setUrl("");
                  setStatus("");
                }}
              >
                Remove link
              </Button>
            )}
          </div>
          <h3 className="font-semibold">WhatsApp review message</h3>
          <p className="text-sm">
            Edit this message before copying it to WhatsApp. Changes to the
            message are temporary.
          </p>
          <textarea
            aria-label="Review message"
            onChange={(event) => {
              const text = event.target.value;
              setDraft(valid ? text.replaceAll(url.trim(), placeholder) : text);
              setStatus("");
            }}
            rows={4}
            value={message}
          />
          {missingLink && (
            <p className="text-sm text-red-700">
              Include your Google review link in the message before copying.
            </p>
          )}
          {draft !== null && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setStatus("");
              }}
            >
              Reset message
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={!valid || missingLink}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(message);
                setStatus("Message copied.");
              } catch {
                setStatus("Select the text above and copy it manually.");
              }
            }}
          >
            Copy message
          </Button>
          <p role="status">{status}</p>
        </div>
      ) : (
        <input type="hidden" name="google_review_url" value={url} />
      )}
    </section>
  );
}
