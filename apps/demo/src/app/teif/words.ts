export const WORDS = {
  en: {
    title: "Find the mistakes in a Tunisian e-invoice before you send it",
    intro:
      "For TEIF files, the format of El Fatoora. Each mistake comes with a plain explanation and the fix. Your file never leaves this browser.",
    source: "Source on GitHub",
    tool: "Invoice checker",
    open: "Open a file",
    mistakes: "Example with mistakes",
    clean: "Correct example",
    other: "Français",
    invoice: "Invoice",
    unread: "The invoice will appear here once the file can be read.",
    fields: {
      seller: "Seller",
      buyer: "Customer",
      date: "Date",
      net: "Total before tax",
      base: "Taxable amount",
      vat: "VAT",
      stamp: "Stamp duty",
      total: "Total to pay",
    },
    none: "No problems found",
    noneMore:
      "Structure, tax numbers, dates and totals agree. This does not guarantee that TTN will accept the file.",
    errors: (n: number) => `${n} ${n === 1 ? "error" : "errors"}`,
    warnings: (n: number) => `${n} ${n === 1 ? "warning" : "warnings"}`,
    and: " and ",
    error: "Error",
    warning: "Warning",
    line: "Line",
    more: (n: number) => `And ${n} more. Fix these first.`,
    file: "The file",
    fileHint: "Paste a TEIF file here, or drop one anywhere on this page.",
    "too-large": "This file is over 20 MB. Check one invoice at a time.",
    "not-utf8":
      "This file is not saved as UTF-8, which El Fatoora expects. Save it as UTF-8 first: accents may look wrong below.",
    developers: "For developers",
    developersMore:
      "This page uses @tnpay/teif, an open-source TypeScript library that creates and checks these invoices.",
    note: "Independent project, not affiliated with TTN. The rules come from TEIF 1.8.8 as republished by an open-source project. Signed files are not supported yet.",
  },
  fr: {
    title:
      "Trouvez les erreurs d'une facture électronique tunisienne avant l'envoi",
    intro:
      "Pour les fichiers TEIF, le format d'El Fatoora. Chaque erreur est expliquée simplement, avec sa correction. Votre fichier ne quitte jamais ce navigateur.",
    source: "Code source sur GitHub",
    tool: "Vérificateur de facture",
    open: "Ouvrir un fichier",
    mistakes: "Exemple avec erreurs",
    clean: "Exemple correct",
    other: "English",
    invoice: "Facture",
    unread: "La facture s'affichera ici dès que le fichier pourra être lu.",
    fields: {
      seller: "Vendeur",
      buyer: "Client",
      date: "Date",
      net: "Total HT",
      base: "Base taxable",
      vat: "TVA",
      stamp: "Timbre fiscal",
      total: "Total TTC",
    },
    none: "Aucun problème trouvé",
    noneMore:
      "La structure, les matricules, les dates et les totaux sont cohérents. Cela ne garantit pas que TTN acceptera le fichier.",
    errors: (n: number) => `${n} ${n < 2 ? "erreur" : "erreurs"}`,
    warnings: (n: number) =>
      `${n} ${n < 2 ? "avertissement" : "avertissements"}`,
    and: " et ",
    error: "Erreur",
    warning: "Avertissement",
    line: "Ligne",
    more: (n: number) => `Et ${n} de plus. Corrigez d'abord celles-ci.`,
    file: "Le fichier",
    fileHint:
      "Collez un fichier TEIF ici, ou déposez-en un n'importe où sur la page.",
    "too-large": "Ce fichier dépasse 20 Mo. Vérifiez une facture à la fois.",
    "not-utf8":
      "Ce fichier n'est pas enregistré en UTF-8, attendu par El Fatoora. Enregistrez-le d'abord en UTF-8 : les accents peuvent être déformés ci-dessous.",
    developers: "Pour les développeurs",
    developersMore:
      "Cette page utilise @tnpay/teif, une bibliothèque TypeScript open source qui crée et vérifie ces factures.",
    note: "Projet indépendant, sans lien avec TTN. Les règles viennent de TEIF 1.8.8, tel que republié par un projet open source. Les fichiers signés ne sont pas encore pris en charge.",
  },
};
