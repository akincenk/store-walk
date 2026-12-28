import type { Messages } from "./en";

// \u00a0 is the no-break space French puts inside « » and before a colon.
const q = (s: string) => `«\u00a0${s}\u00a0»`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n < 2 ? one : many}`;
const itemAt = (item: number, section: number) => `l’élément ${item} de la section ${section}`;
const num = (n?: number) => String(n).replace(".", ",");

/** French (Canada). */
export const fr: Messages = {
  language: "Langue",
  loading: "Chargement...",
  backToList: "Retour à la liste",
  remove: "Retirer",
  yes: "Oui",
  no: "Non",
  na: "S.\u00a0O.",

  update: "Une nouvelle version est prête. Les réponses déjà données sont enregistrées.",
  reload: "Recharger",

  storageFull:
    "L’espace de stockage de l’application est presque plein. Les nouvelles réponses pourraient ne pas être enregistrées.",
  storageNotPersistent:
    "Ce navigateur peut supprimer des tournées si l’appareil manque d’espace ou si l’application n’est pas utilisée pendant un certain temps.",
  storageLink: "Télécharger une sauvegarde",

  startHeading: "Commencer une tournée",
  checklist: "Liste de vérification",
  store: "Magasin",
  by: "Votre nom ou vos initiales",
  start: "Commencer",
  walkNotSaved:
    "La tournée n’a pas pu être enregistrée et n’a donc pas commencé. Libérez de l’espace sur l’appareil et réessayez.",
  notBlank: "Entrez au moins une lettre ou un chiffre, pas seulement des espaces.",

  checklistsHeading: "Vos listes de vérification",
  newChecklist: "Nouvelle liste",
  importLabel: "Importer une liste (fichier JSON)",
  imported: (name, items) =>
    `Liste ${q(name)} importée avec ${plural(items, "élément")}. Elle est maintenant sélectionnée ci-dessus.`,
  checklistRow: (name, items, builtIn) => `${name}, ${plural(items, "élément")}${builtIn ? ", intégrée" : ""}.`,
  edit: "Modifier",
  copy: "Copier",
  editNamed: (name) => `Modifier ${name}`,
  copyNamed: (name) => `Copier ${name}`,
  removeNamed: (name) => `Retirer ${name}`,
  confirmRemoveChecklist: (name) =>
    `Retirer la liste ${q(name)}? Les tournées déjà commencées avec elle gardent leur copie.`,

  openHeading: "En cours",
  noOpen: "Aucune tournée en cours.",
  openRow: (checklist, store, started, answered, total) =>
    `${checklist}, ${store}, commencée le ${started}. ${plural(answered, "réponse")} sur ${total}.`,
  continue: "Continuer",
  delete: "Supprimer",
  confirmDeleteWalk: (checklist, store, started) =>
    `Supprimer la tournée ${q(checklist)} du magasin ${store}, commencée le ${started}?`,

  doneHeading: "Terminées",
  noDone: "Aucune tournée terminée pour l’instant.",
  filter: "Filtrer",
  filterStore: "Magasin visité",
  allStores: "Tous les magasins",
  filterChecklist: "Liste utilisée",
  allChecklists: "Toutes les listes",
  filterFrom: "Terminée à partir du",
  filterTo: "Terminée jusqu’au",
  showing: (shown, all) => `${plural(shown, "tournée affichée", "tournées affichées")} sur ${all}.`,
  clearFilter: "Effacer le filtre",
  downloadShown: "Télécharger les tournées affichées (CSV)",
  downloadAll: "Télécharger toutes les tournées terminées (CSV)",
  doneRow: (checklist, store, finished, by, s) =>
    `${checklist}, ${store}, terminée le ${finished} par ${by}. ${s.yes} Oui, ${s.no} Non, ${s.na} S.\u00a0O.${s.open ? `, ${s.open} sans réponse.` : ""}`,
  view: "Voir",

  cleanUp: "Supprimer les anciennes tournées",
  olderThan: "Terminées depuis plus de (jours)",
  noneOld: "Aucune tournée terminée n’est aussi ancienne.",
  canDelete: (n) => `${plural(n, "tournée peut être supprimée", "tournées peuvent être supprimées")}.`,
  notDownloaded: (n) =>
    `${plural(n, "tournée pas encore téléchargée", "tournées pas encore téléchargées")}\u00a0: téléchargez d’abord le CSV ou une sauvegarde.`,
  deleteOld: "Supprimer ces tournées",
  confirmDeleteOld: (n, days) =>
    `Supprimer de cet appareil ${plural(n, "tournée terminée", "tournées terminées")} depuis plus de ${days} jours? Vérifiez d’abord que vous avez toujours le fichier téléchargé.`,

  backupHeading: "Sauvegarde",
  backupAbout:
    "Un seul fichier avec toutes les tournées et vos listes, à garder en lieu sûr ou à transférer sur un autre appareil.",
  downloadBackup: "Télécharger la sauvegarde",
  restoreLabel: "Restaurer une sauvegarde (fichier JSON)",
  restored: (walks, checklists) =>
    `Éléments restaurés\u00a0: ${plural(walks, "tournée")} et ${plural(checklists, "liste")}.`,
  skipped: (n) => `Déjà sur cet appareil et ignorés\u00a0: ${n}.`,
  backupTooLarge: "Ce fichier est trop volumineux pour une sauvegarde (plus de 100 Mo).",
  backupNotJson: "Ce fichier n’est pas un JSON valide. Il est peut-être endommagé ou copié en partie seulement.",
  backupForeign: "Ce fichier n’est pas une sauvegarde de store-walk.",
  backupVersion:
    "Cette sauvegarde vient d’une autre version de store-walk. Rechargez l’application pour la mettre à jour, puis réessayez.",
  backupBadWalk: (n, why) => `La tournée ${n} du fichier est illisible\u00a0: ${why}`,

  walkMissing: "Cette tournée est introuvable. Elle a peut-être été supprimée.",
  walkLine: (store, by, started, finished) =>
    `${store}, ${by}, commencée le ${started}${finished ? `, terminée le ${finished}` : ""}.`,
  answered: (n, total) => `${plural(n, "réponse")} sur ${total}`,
  answerNotSaved:
    "Votre dernière modification n’a pas pu être enregistrée. La tournée ci-dessous montre ce qui est conservé sur cet appareil. Elle a peut-être été terminée dans un autre onglet, ou l’espace de stockage est plein.",
  beforeFinishing: "Avant de terminer\u00a0:",
  notAnswered: (item) => `Sans réponse\u00a0: ${item}`,
  noteForNo: (item) => `Ajoutez une note pour ${q("Non")}\u00a0: ${item}`,
  noteForReading: (item) => `Ajoutez une note pour la mesure hors limites\u00a0: ${item}`,
  requiredMark: "(obligatoire)",
  note: "Note",
  noteNeededNo: "Note (obligatoire pour Non)",
  noteNeededReading: "Note (obligatoire, hors limites)",
  finish: "Terminer la tournée",
  reading: (unit) => (unit ? `Mesure (${unit})` : "Mesure"),
  allowed: (range) => `Permis\u00a0: ${range}.`,
  changeSign: "Changer le signe",
  notNumber: "Entrez un nombre, par exemple 3,5 ou -18.",
  outOfRange: "Cette mesure est hors limites.",
  range: (min, max) =>
    min === undefined
      ? `au plus ${num(max)}`
      : max === undefined
        ? `au moins ${num(min)}`
        : `de ${num(min)} à ${num(max)}`,

  checklistMissing: "Cette liste est introuvable. Elle a peut-être été retirée.",
  editHeading: "Modifier la liste",
  draftRestored: "Vos modifications non enregistrées ont été rétablies.",
  oneLanguage:
    "Cette liste contient du texte en plusieurs langues. L’enregistrer ici ne garde que le texte que vous voyez.",
  checklistName: "Nom de la liste",
  copyOf: (name, n) => (n === 1 ? `${name} (copie)` : `${name} (copie ${n})`),
  section: (n) => `Section ${n}`,
  sectionTitle: (n) => `Titre de la section ${n}`,
  item: (n) => `Élément ${n}`,
  inSection: (n) => `de la section ${n}`,
  up: "Monter",
  down: "Descendre",
  moveSectionUp: (n) => `Monter la section ${n}`,
  moveSectionDown: (n) => `Descendre la section ${n}`,
  removeSection: "Retirer la section",
  removeSectionNumber: (n) => `Retirer la section ${n}`,
  confirmRemoveSection: (title, items) => `Retirer la section ${q(title)} (${plural(items, "élément")})?`,
  moveItemUp: (i, s) => `Monter ${itemAt(i, s)}`,
  moveItemDown: (i, s) => `Descendre ${itemAt(i, s)}`,
  removeItem: (i, s) => `Retirer ${itemAt(i, s)}`,
  required: "Obligatoire",
  requiredItem: (i, s) => `Obligatoire, ${itemAt(i, s)}`,
  number: "Mesure en chiffres, par exemple une température",
  numberItem: (i, s) => `Mesure en chiffres, ${itemAt(i, s)}`,
  lowest: "Minimum permis",
  highest: "Maximum permis",
  unit: "Unité",
  fieldOfItem: (field, i, s) => `${field}, ${itemAt(i, s)}`,
  addItem: "Ajouter un élément",
  addItemTo: (s) => `Ajouter un élément à la section ${s}`,
  addSection: "Ajouter une section",
  save: "Enregistrer la liste",
  cancel: "Annuler",
  confirmDiscard: "Abandonner vos modifications à cette liste?",
  nameTaken: (name) => `Une liste nommée ${q(name)} existe déjà. Choisissez un autre nom.`,
  checklistNotSaved: "La liste n’a pas pu être enregistrée. Libérez de l’espace sur l’appareil et réessayez.",
  needsSection: "Ajoutez au moins une section.",
  emptySection: (title) => `La section ${q(title)} est vide. Ajoutez un élément ou retirez la section.`,
  needsRange: (item) => `Entrez un minimum ou un maximum permis pour ${q(item)}.`,
  rangeReversed: (item) => `Le minimum permis pour ${q(item)} est plus grand que le maximum.`,
};
