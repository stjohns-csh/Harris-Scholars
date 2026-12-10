import { useEffect, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Draws every page of a PDF as a picture, so it can be printed together with the rest of the application. */
export function PdfPages({ url, label }: { url: string; label: string }) {
  const [pages, setPages] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const task = pdfjs.getDocument({ url });
    (async () => {
      try {
        const doc = await task.promise;
        const out: string[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const viewport = page.getViewport({ scale: 1.6 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          await page.render({ canvas, viewport }).promise;
          out.push(canvas.toDataURL("image/jpeg", 0.88));
          if (!active) return;
        }
        if (active) setPages(out);
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
      void task.destroy();
    };
  }, [url]);

  if (failed) return <p role="alert">We could not draw this PDF for printing. Open it from the application page and print it separately: {label}.</p>;
  if (pages.length === 0) return <p role="status">Preparing {label}…</p>;
  return (
    <>
      {pages.map((src, i) => (
        <img key={i} src={src} alt={`${label}, page ${i + 1} of ${pages.length}`} className="print-page-image" />
      ))}
    </>
  );
}
