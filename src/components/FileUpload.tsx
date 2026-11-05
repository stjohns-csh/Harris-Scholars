import { useId, useState } from "react";

/**
 * Upload area for transcripts and letters. A phone photo works.
 * This version only picks a file; saving it to private storage is added in step 4.
 */
export function FileUpload({ label, help = "PDF or a clear photo. A phone camera works." }: { label: string; help?: string }) {
  const id = useId();
  const [names, setNames] = useState<string[]>([]);
  return (
    <div className="upload">
      <div className="upload-box">
        <strong>{label}</strong>
        <span className="hint">{help}</span>
        <label htmlFor={id} className="btn btn-secondary" style={{ cursor: "pointer" }}>
          Choose a file
        </label>
        <input
          id={id}
          className="visually-hidden"
          type="file"
          accept="application/pdf,image/*"
          multiple
          onChange={(e) => setNames(Array.from(e.target.files ?? []).map((f) => f.name))}
        />
      </div>
      <div aria-live="polite" className="small">
        {names.length > 0 ? `Selected: ${names.join(", ")}` : "No file chosen yet."}
      </div>
    </div>
  );
}
