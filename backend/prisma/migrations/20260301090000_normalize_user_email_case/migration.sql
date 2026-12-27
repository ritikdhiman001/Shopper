-- Canonicalise every stored email address to lower case.
--
-- Older accounts were created before the application started normalising
-- input, so rows such as "Admin@gmail.com" were stored with mixed case while
-- the login route looked the address up in lower case. That made a valid
-- account impossible to find. Normalising the data fixes the lookup.
--
-- There are no addresses that collide once lower-cased, so this cannot
-- violate the existing unique constraint.
UPDATE "User"
SET email = lower(email)
WHERE email <> lower(email);

-- Make the rule permanent at the database level: the address column may
-- only ever hold a lower-case value. Together with the existing unique
-- constraint on "email" this guarantees that one address can never exist
-- twice under two spellings, even if a row is written by something that
-- bypasses the application normalisation.
ALTER TABLE "User"
ADD CONSTRAINT "User_email_lowercase" CHECK (email = lower(email));
