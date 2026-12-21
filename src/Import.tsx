import React, { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { api } from "./model";

export function ImportCustomers({
  close,
  saved,
}: {
  close: () => void;
  saved: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [rows, setRows] = useState<string[][]>([]),
    [fileName, setFileName] = useState(""),
    [name, n] = useState(0),
    [phone, p] = useState(1),
    [location, l] = useState(-1),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function read(file?: File) {
    fail("");
    setRows([]);
    setFileName(file?.name || "");
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 2_000_000 || !/[.](csv|xlsx)$/i.test(file.name))
        throw Error("Choose a CSV or XLSX file under 2 MB.");
      let data: string[][];
      if (/\.csv$/i.test(file.name)) {
        const { default: parse } = await import("papaparse");
        const result = parse.parse<string[]>(await file.text(), {
          skipEmptyLines: "greedy",
          preview: 1002,
        });
        if (result.errors.some((e) => e.code !== "UndetectableDelimiter"))
          throw Error("The CSV contains invalid rows.");
        data = result.data;
      } else {
        const { readSheet } = await import("read-excel-file/browser");
        data = (await readSheet(file, 1)).map((row) =>
          row.map((v) => String(v ?? "")),
        );
      }
      if (data.length < 2 || data.length > 1001 || data[0].length < 2)
        throw Error("Include column headings and 1–1,000 customer rows.");
      setRows(data);
      n(0);
      p(1);
      l(-1);
    } catch (e: any) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }

  const column = (
    label: string,
    v: number,
    change: (n: number) => void,
    optional = false,
  ) => (
    <label>
      {label}
      <select value={v} onChange={(e) => change(+e.target.value)}>
        {optional && <option value={-1}>Skip</option>}
        {rows[0]?.map((s, i) => (
          <option key={i} value={i}>
            {s || "Column " + (i + 1)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <dialog ref={dialog} onCancel={close} aria-labelledby="importTitle">
      <div className="modalBody">
        <header>
          <div>
            <small>SUBHAK WORKSPACE</small>
            <h2 id="importTitle">Import customers</h2>
          </div>
          <button
            type="button"
            className="iconBtn"
            aria-label="Close"
            onClick={close}
          >
            <X size={18} />
          </button>
        </header>
        <div className="fields">
          <label className="fullField">
            Customer file
            <span className="filePick">
              <Upload size={15} />
              <span>{fileName || "Choose CSV or XLSX file (max 2 MB)"}</span>
              <input
                type="file"
                accept=".csv,.xlsx"
                className="srOnlyInput"
                onChange={(e) => read(e.target.files?.[0])}
              />
            </span>
          </label>
          {rows.length > 0 && (
            <>
              {column("Full name column", name, n)}
              {column("Phone column", phone, p)}
              {column("Location column", location, l, true)}
              <p className="hintBanner">
                {rows.length - 1} rows detected · Marketing consent defaults to
                excluded. Duplicate phone numbers are skipped.
              </p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={busy || !rows.length || name === phone}
            onClick={async () => {
              fail("");
              setBusy(true);
              try {
                await api("action", {
                  action: "import",
                  values: {
                    fileName,
                    rows: rows.slice(1).map((r) => ({
                      name: r[name],
                      phone: r[phone],
                      location: r[location] || "",
                    })),
                  },
                });
                await saved();
                close();
              } catch (e: any) {
                fail(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Processing…" : "Import customers"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
