import { useMemo } from "react";

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Splits text into plain and matched parts for keyword highlighting. Matching
 * is case-insensitive and ignores one-character noise words.
 */
const getHighlightParts = (text, query) => {
  const source = String(text ?? "");
  const tokens = [
    ...new Set(
      String(query ?? "")
        .toLowerCase()
        .split(/\s+/)
        .map((token) => token.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, ""))
        .filter((token) => token.length >= 2),
    ),
  ];

  if (!tokens.length) return [{ text: source, match: false }];

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  return source
    .split(pattern)
    .map((part, index) => ({
      text: part,
      match: index % 2 === 1 && tokens.includes(part.toLowerCase()),
    }))
    .filter((part) => part.text !== "");
};

const Highlight = ({ text, query, className = "" }) => {
  const parts = useMemo(() => getHighlightParts(text, query), [text, query]);

  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.match ? (
          <mark
            key={index}
            className="rounded bg-brand/20 px-0.5 text-ink dark:bg-brand/30"
          >
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </span>
  );
};

export default Highlight;
