const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const itemAt = (item: number, section: number) => `item ${item} in section ${section}`;

/** Every text the app shows, except messages about the format of a JSON file, which name its English field names. */
export const en = {
  language: "Language",
  loading: "Loading...",
  backToList: "Back to list",
  remove: "Remove",
  yes: "Yes",
  no: "No",
  na: "N/A",

  update: "A new version is ready. Answers already given are saved.",
  reload: "Reload",

  storageFull: "Storage for this app is nearly full, so new answers may not be saved.",
  storageNotPersistent:
    "This browser may delete walks if the device runs low on space or the app is not used for a while.",
  storageLink: "Download a backup",

  startHeading: "Start a walk",
  checklist: "Checklist",
  store: "Store",
  by: "Your name or initials",
  start: "Start",
  notBlank: "Type at least one letter or number, not only spaces.",

  checklistsHeading: "Your checklists",
  newChecklist: "New checklist",
  importLabel: "Import a checklist (JSON file)",
  imported: (name: string, items: number) =>
    `Imported "${name}" with ${plural(items, "item")}. It is now selected above.`,
  checklistRow: (name: string, items: number, builtIn: boolean) =>
    `${name}, ${plural(items, "item")}${builtIn ? ", built in" : ""}.`,
  edit: "Edit",
  copy: "Copy",
  editNamed: (name: string) => `Edit ${name}`,
  copyNamed: (name: string) => `Copy ${name}`,
  removeNamed: (name: string) => `Remove ${name}`,
  confirmRemoveChecklist: (name: string) =>
    `Remove the checklist "${name}"? Walks already started with it keep their copy.`,

  openHeading: "In progress",
  noOpen: "No walks in progress.",
  openRow: (checklist: string, store: string, started: string, answered: number, total: number) =>
    `${checklist}, ${store}, started ${started}. ${answered} of ${total} answered.`,
  continue: "Continue",
  delete: "Delete",
  confirmDeleteWalk: (checklist: string, store: string, started: string) =>
    `Delete the ${checklist} walk for ${store} started ${started}?`,

  doneHeading: "Finished",
  noDone: "No finished walks yet.",
  filter: "Filter",
  filterStore: "Store walked",
  allStores: "All stores",
  filterChecklist: "Checklist used",
  allChecklists: "All checklists",
  filterFrom: "Finished from",
  filterTo: "Finished to",
  showing: (shown: number, all: number) => `Showing ${shown} of ${all} finished walks.`,
  clearFilter: "Clear filter",
  downloadShown: "Download shown walks as CSV",
  downloadAll: "Download all finished as CSV",
  doneRow: (
    checklist: string,
    store: string,
    finished: string,
    by: string,
    s: { yes: number; no: number; na: number; open: number },
  ) =>
    `${checklist}, ${store}, finished ${finished} by ${by}. ${s.yes} Yes, ${s.no} No, ${s.na} N/A${s.open ? `, ${s.open} not answered` : ""}.`,
  view: "View",

  cleanUp: "Clean up old walks",
  olderThan: "Older than (days)",
  noneOld: "No finished walks are that old.",
  canDelete: (n: number) => `${n} can be deleted.`,
  notDownloaded: (n: number) => `${n} not downloaded yet: download the CSV or a backup first.`,
  deleteOld: "Delete old walks",
  confirmDeleteOld: (n: number, days: string) =>
    `Delete ${plural(n, "finished walk")} older than ${days} days from this device? Check first that you still have the downloaded file.`,

  backupHeading: "Backup",
  backupAbout: "One file with all walks and your checklists, to keep safe or to move to another device.",
  downloadBackup: "Download backup",
  restoreLabel: "Restore from a backup (JSON file)",
  restored: (walks: number, checklists: number) =>
    `Restored ${plural(walks, "walk")} and ${plural(checklists, "checklist")}.`,
  skipped: (n: number) => `Skipped ${n} already on this device.`,
  backupTooLarge: "That file is too large for a backup (over 100 MB).",
  backupNotJson: "That file is not valid JSON. It may be damaged or only partly copied.",
  backupForeign: "That file is not a store-walk backup.",
  backupVersion:
    "That backup was made by a different version of store-walk. Reload the app to update it, then try again.",
  backupBadWalk: (n: number, why: string) => `Walk ${n} in the file cannot be read: ${why}`,

  walkMissing: "This walk was not found. It may have been deleted.",
  walkLine: (store: string, by: string, started: string, finished: string | null) =>
    `${store}, ${by}, started ${started}${finished ? `, finished ${finished}` : ""}.`,
  answered: (n: number, total: number) => `${n} of ${total} answered`,
  beforeFinishing: "Before finishing:",
  notAnswered: (item: string) => `Not answered: ${item}`,
  noteForNo: (item: string) => `Add a note for "No": ${item}`,
  noteForReading: (item: string) => `Add a note for the reading out of range: ${item}`,
  requiredMark: "(required)",
  note: "Note",
  noteNeededNo: "Note (needed for No)",
  noteNeededReading: "Note (needed, out of range)",
  finish: "Finish walk",
  reading: (unit?: string) => (unit ? `Reading (${unit})` : "Reading"),
  allowed: (range: string) => `Allowed: ${range}.`,
  outOfRange: "This reading is out of range.",
  range: (min?: number, max?: number) =>
    min === undefined ? `at most ${max}` : max === undefined ? `at least ${min}` : `${min} to ${max}`,

  checklistMissing: "This checklist was not found. It may have been removed.",
  editHeading: "Edit checklist",
  draftRestored: "Your unsaved changes were restored.",
  oneLanguage: "This checklist has text in more than one language. Saving here keeps only the text you see.",
  checklistName: "Checklist name",
  copyOf: (name: string, n: number) => (n === 1 ? `${name} (copy)` : `${name} (copy ${n})`),
  section: (n: number) => `Section ${n}`,
  sectionTitle: (n: number) => `Section ${n} title`,
  item: (n: number) => `Item ${n}`,
  inSection: (n: number) => `in section ${n}`,
  up: "Up",
  down: "Down",
  moveSectionUp: (n: number) => `Move section ${n} up`,
  moveSectionDown: (n: number) => `Move section ${n} down`,
  removeSection: "Remove section",
  removeSectionNumber: (n: number) => `Remove section ${n}`,
  confirmRemoveSection: (title: string, items: number) => `Remove section "${title}" and its ${plural(items, "item")}?`,
  moveItemUp: (i: number, s: number) => `Move ${itemAt(i, s)} up`,
  moveItemDown: (i: number, s: number) => `Move ${itemAt(i, s)} down`,
  removeItem: (i: number, s: number) => `Remove ${itemAt(i, s)}`,
  required: "Required",
  requiredItem: (i: number, s: number) => `Required, ${itemAt(i, s)}`,
  number: "Number reading, such as a temperature",
  numberItem: (i: number, s: number) => `Number reading, ${itemAt(i, s)}`,
  lowest: "Lowest allowed",
  highest: "Highest allowed",
  unit: "Unit",
  fieldOfItem: (field: string, i: number, s: number) => `${field}, ${itemAt(i, s)}`,
  addItem: "Add item",
  addItemTo: (s: number) => `Add item to section ${s}`,
  addSection: "Add section",
  save: "Save checklist",
  cancel: "Cancel",
  confirmDiscard: "Discard your changes to this checklist?",
  nameTaken: (name: string) => `A checklist named "${name}" already exists. Choose another name.`,
  needsSection: "Add at least one section.",
  emptySection: (title: string) => `Section "${title}" has no items. Add an item or remove the section.`,
  needsRange: (item: string) => `Enter a lowest or highest allowed number for "${item}".`,
  rangeReversed: (item: string) => `The lowest allowed number for "${item}" is larger than the highest.`,
};

export type Messages = typeof en;
