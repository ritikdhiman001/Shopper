import { useEffect, useRef, useState } from "react";
import { Box, Link2, Trash2 } from "lucide-react";
import { fieldClass } from "../UI/Primitives";
import { validateModelFile } from "../../lib/modelUpload";

/**
 * The 3D model field of the product form.
 *
 * A model can be supplied in two ways:
 *
 *   - a `.glb` or `.gltf` file, which is stored in the same Cloudinary
 *     account as the product images;
 *   - a link to a model that is already hosted somewhere.
 *
 * The checks here mirror the ones on the server, so a file that would be
 * refused is refused before it is uploaded.
 */
const labelClass = "text-xs font-semibold uppercase tracking-wide text-muted";

const ModelUploadField = ({
  id = "product-model3d",
  value = {},
  onChange,
  disabled = false,
  hasModel = false,
}) => {
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState(value.url || "");
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    setUrl(value.url || "");
  }, [value.url]);

  // The next state is given in full, so clearing the file really clears it
  // instead of falling back to the value it had before. A field that is not
  // mentioned keeps its current value.
  const emit = (next) => {
    onChange?.({
      file: "file" in next ? next.file : file,
      url: "url" in next ? next.url : url,
      remove: "remove" in next ? next.remove : false,
    });
  };

  const handleFile = (event) => {
    const picked = event.target.files?.[0] || null;
    const invalid = picked ? validateModelFile(picked) : null;
    setError(invalid || "");
    setFile(invalid ? null : picked);
    emit({ file: invalid ? null : picked });
    if (invalid && inputRef.current) inputRef.current.value = "";
  };

  const handleUrl = (event) => {
    const next = event.target.value;
    setUrl(next);
    emit({ url: next });
  };

  const handleRemove = () => {
    setFile(null);
    setUrl("");
    setError("");
    if (inputRef.current) inputRef.current.value = "";
    emit({ file: null, url: "", remove: true });
  };

  return (
    <div className="flex flex-col gap-2">
      <span className={labelClass}>3D Model (optional)</span>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-mist/50 p-3">
        <div className="flex items-start gap-2 text-xs text-muted">
          <Box size={14} className="mt-0.5 shrink-0" />
          <p>
            Upload a{" "}
            <span className="font-semibold text-ink">.glb</span> or{" "}
            <span className="font-semibold text-ink">.gltf</span> file to let
            shoppers spin the product in 3D. A product without a model keeps
            showing its photograph.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          id={id}
          name="model3d"
          accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
          disabled={disabled}
          onChange={handleFile}
          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
        />

        <div className="flex items-center gap-2">
          <Link2 size={14} className="shrink-0 text-faint" />
          <input
            type="url"
            value={url}
            placeholder="…or link to a hosted .glb file"
            disabled={disabled}
            onChange={handleUrl}
            aria-label="3D model URL"
            className={fieldClass}
          />
        </div>

        {hasModel ? (
          <button
            type="button"
            onClick={handleRemove}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-red-600 transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 size={13} /> Remove the current 3D model
          </button>
        ) : null}

        {error ? <p className="text-xs font-medium text-red-600">{error}</p> : null}
      </div>
    </div>
  );
};

export default ModelUploadField;
