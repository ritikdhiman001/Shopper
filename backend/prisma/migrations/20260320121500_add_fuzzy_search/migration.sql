-- Levenshtein matching lets the search fallback catch transposed characters
-- ("shrit" -> "shirt") that trigram similarity alone misses. It is only used
-- when the indexed full-text/trigram query returns no results.
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;
