export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Safari may start reading the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
