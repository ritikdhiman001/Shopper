import { useRef, useState } from "react";
import { Camera, LoaderCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { uploadMyAvatar } from "../../lib/api";
import { memberSince, profileInitials } from "../../lib/profile";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/**
 * Profile header with the shopper's photo, name, email and join date.
 *
 * The photo is uploaded straight to the server, which stores it on Cloudinary
 * and returns the permanent URL. Only image files are accepted, and the file
 * size is checked before anything is sent.
 */
export default function ProfileHeader({ profile, onUpdated }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  // The profile may be incomplete — a shopper with no name yet, or a record
  // the API returned with missing fields — so every value has a fallback.
  const source =
    profile && typeof profile === "object" ? profile : {};
  const name = source.name || "Shopper";
  const initials = profileInitials(name);
  const avatarUrl = source.avatarUrl || "";

  const pick = () => inputRef.current?.click();

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    // Reset the input so picking the same file again still fires a change.
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file for your profile photo");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("That image is too large. Please choose one under 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const res = await uploadMyAvatar(file);
      toast.success("Profile photo updated");
      onUpdated?.(res?.data || null);
    } catch (err) {
      toast.error(err?.message || "We could not upload that photo.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <header className="relative overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-r from-brand-solid/90 via-brand/70 to-transparent" />
      <div className="relative flex flex-col items-center gap-5 px-6 pb-6 pt-16 text-center sm:flex-row sm:items-end sm:gap-6 sm:px-8 sm:pb-8 sm:text-left">
        <div className="relative shrink-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={name}
              className="h-24 w-24 rounded-full border-4 border-surface object-cover shadow-lg"
            />
          ) : (
            <span className="grid h-24 w-24 place-items-center rounded-full border-4 border-surface bg-ink font-display text-3xl font-bold text-on-ink shadow-lg">
              {initials}
            </span>
          )}

          <button
            type="button"
            onClick={pick}
            disabled={uploading}
            aria-label="Change profile photo"
            className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink shadow-sm transition-colors hover:bg-mist disabled:opacity-60"
          >
            {uploading ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Camera size={15} />
            )}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleFile}
          />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {name}
          </h1>
          <p className="mt-1 truncate text-sm text-muted">
            {source.email || "No email on file"}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            {source.phone ? (
              <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink">
                {source.phone}
              </span>
            ) : null}
            <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-muted">
              Member since {memberSince(source.createdAt) || "today"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
