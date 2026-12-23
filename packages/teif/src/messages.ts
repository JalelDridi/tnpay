import type { Issue, Lang, Severity } from "./types";

export type Params = Record<string, string | number>;
type Text = (p: Params) => [message: string, fix: string];
interface Definition {
  severity: Severity;
  en: Text;
  fr: Text;
}

const error = (en: Text, fr: Text): Definition => ({
  severity: "error",
  en,
  fr,
});
const warning = (en: Text, fr: Text): Definition => ({
  severity: "warning",
  en,
  fr,
});

export const MESSAGES = {
  // Reading the file
  FILE_EMPTY: error(
    () => ["The file is empty.", "Export the invoice again."],
    () => ["Le fichier est vide.", "Exportez à nouveau la facture."],
  ),
  FILE_TOO_LARGE: error(
    (p) => [
      `The file is too large to check here (over ${p.max} million characters).`,
      "Check one invoice at a time.",
    ],
    (p) => [
      `Le fichier est trop volumineux pour être vérifié ici (plus de ${p.max} millions de caractères).`,
      "Vérifiez une facture à la fois.",
    ],
  ),
  XML_MALFORMED: error(
    (p) => [
      `The file is not well-formed XML: ${p.detail}`,
      "Fix the XML at this position, then check again: the rest could not be read.",
    ],
    (p) => [
      `Le fichier n'est pas un XML bien formé : ${p.detail}`,
      "Corrigez le XML à cet endroit, puis relancez la vérification : la suite n'a pas pu être lue.",
    ],
  ),
  XML_DOCTYPE: error(
    () => [
      "The file contains a DOCTYPE, which this checker refuses for safety.",
      "Remove the DOCTYPE line.",
    ],
    () => [
      "Le fichier contient un DOCTYPE, refusé ici par sécurité.",
      "Supprimez la ligne DOCTYPE.",
    ],
  ),
  XML_TOO_DEEP: error(
    () => [
      "The elements are nested too deeply to be an invoice.",
      "Check the sub-lines (SubLin).",
    ],
    () => [
      "Les éléments sont imbriqués trop profondément pour une facture.",
      "Vérifiez les sous-lignes (SubLin).",
    ],
  ),
  ENCODING: error(
    (p) => [
      `The file declares the encoding ${p.encoding}, but El Fatoora expects UTF-8.`,
      'Save the file as UTF-8 and write encoding="UTF-8" on the first line.',
    ],
    (p) => [
      `Le fichier déclare l'encodage ${p.encoding}, mais El Fatoora attend de l'UTF-8.`,
      'Enregistrez le fichier en UTF-8 et écrivez encoding="UTF-8" sur la première ligne.',
    ],
  ),
  NOT_TEIF: error(
    (p) => [
      `This is not a TEIF invoice: the main element is ${p.name}.`,
      "Choose the TEIF file exported by your invoicing software.",
    ],
    (p) => [
      `Ce n'est pas une facture TEIF : l'élément principal est ${p.name}.`,
      "Choisissez le fichier TEIF exporté par votre logiciel de facturation.",
    ],
  ),
  NAMESPACE: error(
    (p) => [
      `The element ${p.name} has an XML namespace, and TEIF uses none.`,
      "Remove the xmlns attribute or the prefix.",
    ],
    (p) => [
      `L'élément ${p.name} porte un espace de noms XML, alors que TEIF n'en utilise pas.`,
      "Supprimez l'attribut xmlns ou le préfixe.",
    ],
  ),
  SIGNED_FILE: error(
    () => [
      "This file is already signed, and signed files are not supported yet.",
      "Check the invoice before you sign it.",
    ],
    () => [
      "Ce fichier est déjà signé, et les fichiers signés ne sont pas encore pris en charge.",
      "Vérifiez la facture avant de la signer.",
    ],
  ),

  // Structure
  ELEMENT_UNKNOWN: error(
    (p) => [
      `${p.name} is not allowed inside ${p.parent}.`,
      `Remove it or check the spelling. Allowed here: ${p.allowed}.`,
    ],
    (p) => [
      `${p.name} n'est pas autorisé dans ${p.parent}.`,
      `Supprimez-le ou vérifiez l'orthographe. Autorisés ici : ${p.allowed}.`,
    ],
  ),
  ELEMENT_MISSING: error(
    (p) => [
      `${p.name} is missing inside ${p.parent}.`,
      `Add ${p.name}. The order is: ${p.allowed}.`,
    ],
    (p) => [
      `Il manque ${p.name} dans ${p.parent}.`,
      `Ajoutez ${p.name}. L'ordre est : ${p.allowed}.`,
    ],
  ),
  ELEMENT_ORDER: error(
    (p) => [
      `${p.name} is in the wrong place inside ${p.parent}.`,
      `Follow this order: ${p.allowed}.`,
    ],
    (p) => [
      `${p.name} est mal placé dans ${p.parent}.`,
      `Respectez cet ordre : ${p.allowed}.`,
    ],
  ),
  ELEMENT_REPEATED: error(
    (p) => [
      `${p.name} appears more than once inside ${p.parent}.`,
      "Keep only one.",
    ],
    (p) => [
      `${p.name} apparaît plusieurs fois dans ${p.parent}.`,
      "N'en gardez qu'un.",
    ],
  ),
  TEXT_UNEXPECTED: error(
    (p) => [`There is loose text inside ${p.name}.`, "Remove it."],
    (p) => [`Il y a du texte isolé dans ${p.name}.`, "Supprimez-le."],
  ),
  ATTRIBUTE_UNKNOWN: error(
    (p) => [
      `The attribute ${p.name} is not allowed on ${p.parent}.`,
      "Remove it.",
    ],
    (p) => [
      `L'attribut ${p.name} n'est pas autorisé sur ${p.parent}.`,
      "Supprimez-le.",
    ],
  ),
  ATTRIBUTE_MISSING: error(
    (p) => [
      `The attribute ${p.name} is missing on ${p.parent}.`,
      `Add ${p.name}${p.allowed ? `. Allowed values: ${p.allowed}` : ""}.`,
    ],
    (p) => [
      `Il manque l'attribut ${p.name} sur ${p.parent}.`,
      `Ajoutez ${p.name}${p.allowed ? `. Valeurs autorisées : ${p.allowed}` : ""}.`,
    ],
  ),
  VALUE_EMPTY: error(
    (p) => [`${p.name} is empty.`, "Fill it in."],
    (p) => [`${p.name} est vide.`, "Renseignez-le."],
  ),
  VALUE_TOO_LONG: error(
    (p) => [
      `${p.name} has ${p.length} characters, and the limit is ${p.max}.`,
      "Shorten it.",
    ],
    (p) => [
      `${p.name} contient ${p.length} caractères, et la limite est de ${p.max}.`,
      "Raccourcissez-le.",
    ],
  ),
  VALUE_NOT_ALLOWED: error(
    (p) => [
      `“${p.value}” is not an allowed value for ${p.name}.`,
      `Use one of: ${p.allowed}.`,
    ],
    (p) => [
      `« ${p.value} » n'est pas une valeur autorisée pour ${p.name}.`,
      `Utilisez l'une de ces valeurs : ${p.allowed}.`,
    ],
  ),
  AMOUNT_FORMAT: error(
    (p) => [
      `“${p.value}” is not written as an amount.`,
      "Use digits and a point, with at most 5 decimals and no spaces: 1650.000.",
    ],
    (p) => [
      `« ${p.value} » n'est pas écrit comme un montant.`,
      "Utilisez des chiffres et un point, avec 5 décimales au plus et sans espaces : 1650.000.",
    ],
  ),

  // Identifiers
  TAX_ID_SEPARATORS: error(
    (p) => [
      `The tax number “${p.value}” is not in the expected form.`,
      `Write it without slashes or spaces, in capitals: ${p.repaired}.`,
    ],
    (p) => [
      `Le matricule fiscal « ${p.value} » n'a pas la forme attendue.`,
      `Écrivez-le sans barres ni espaces, en majuscules : ${p.repaired}.`,
    ],
  ),
  TAX_ID_NOT_IN_SCHEMA: error(
    (p) => [
      `The tax number “${p.value}” follows the TEIF guide, but the official schema refuses it for the seller.`,
      "The schema does not accept VAT code F, category E or an establishment other than 000. Ask TTN support how to declare it.",
    ],
    (p) => [
      `Le matricule fiscal « ${p.value} » respecte le guide TEIF, mais le schéma officiel le refuse pour le vendeur.`,
      "Le schéma n'accepte ni le code TVA F, ni la catégorie E, ni un établissement autre que 000. Demandez au support de TTN comment le déclarer.",
    ],
  ),
  TAX_ID_FORMAT: error(
    (p) => [
      `“${p.value}” is not a Tunisian tax number.`,
      "Write 7 digits, the control letter, the VAT code, the category and 3 digits, like 1234567XAM000.",
    ],
    (p) => [
      `« ${p.value} » n'est pas un matricule fiscal tunisien.`,
      "Écrivez 7 chiffres, la lettre de contrôle, le code TVA, la catégorie et 3 chiffres, comme 1234567XAM000.",
    ],
  ),
  PARTNER_TAX_ID: warning(
    (p) => [
      `The tax number “${p.value}” looks wrong. The schema does not check it here, so the file may still pass.`,
      "Compare it with the partner's tax card. The usual form is 1234567XAM000.",
    ],
    (p) => [
      `Le matricule fiscal « ${p.value} » semble incorrect. Le schéma ne le vérifie pas ici, le fichier peut donc passer.`,
      "Comparez-le à la carte d'identification fiscale du partenaire. La forme habituelle est 1234567XAM000.",
    ],
  ),
  CIN_FORMAT: error(
    (p) => [`“${p.value}” is not a CIN number.`, "A CIN has exactly 8 digits."],
    (p) => [
      `« ${p.value} » n'est pas un numéro de CIN.`,
      "Une CIN comporte exactement 8 chiffres.",
    ],
  ),
  RESIDENCE_PERMIT_FORMAT: error(
    (p) => [
      `“${p.value}” is not a residence permit number.`,
      "A residence permit has exactly 9 digits.",
    ],
    (p) => [
      `« ${p.value} » n'est pas un numéro de carte de séjour.`,
      "Une carte de séjour comporte exactement 9 chiffres.",
    ],
  ),

  // Rules the schema does not contain
  PAYMENT_CODE: error(
    (p) => [
      `“${p.value}” is not a known code for ${p.name}.`,
      `Use one of: ${p.allowed}.`,
    ],
    (p) => [
      `« ${p.value} » n'est pas un code connu pour ${p.name}.`,
      `Utilisez l'un de ces codes : ${p.allowed}.`,
    ],
  ),
  DATE_FORMAT: error(
    (p) => [
      `The date “${p.value}” does not match its format, ${p.format}.`,
      p.repaired
        ? `Write ${p.repaired}.`
        : "Write day, month and two-digit year with no separators: 231226 for 23 December 2026.",
    ],
    (p) => [
      `La date « ${p.value} » ne correspond pas à son format, ${p.format}.`,
      p.repaired
        ? `Écrivez ${p.repaired}.`
        : "Écrivez le jour, le mois et l'année sur deux chiffres, sans séparateurs : 231226 pour le 23 décembre 2026.",
    ],
  ),
  DATE_IMPOSSIBLE: error(
    (p) => [
      `“${p.value}” is not a real date or time.`,
      "Check the day and the month. The order is day, month, year.",
    ],
    (p) => [
      `« ${p.value} » n'est pas une date ou une heure réelle.`,
      "Vérifiez le jour et le mois. L'ordre est jour, mois, année.",
    ],
  ),
  PERIOD_REVERSED: error(
    (p) => [
      `The period “${p.value}” ends before it starts.`,
      "Put the start date first.",
    ],
    (p) => [
      `La période « ${p.value} » se termine avant de commencer.`,
      "Mettez la date de début en premier.",
    ],
  ),
  RATE_NOT_NUMBER: error(
    (p) => [
      `“${p.value}” is not a number, but ${p.name} must be one.`,
      "Write only the number, without a percent sign or a comma: 19.",
    ],
    (p) => [
      `« ${p.value} » n'est pas un nombre, alors que ${p.name} doit en être un.`,
      "Écrivez seulement le nombre, sans signe pour cent ni virgule : 19.",
    ],
  ),

  // Totals
  AMOUNTS_SWAPPED: warning(
    (p) => [
      "The taxable amount and the tax look swapped.",
      `${p.rate}% of ${p.base} is not ${p.tax}, but the other way round it works. I-177 is the taxable amount and I-178 is the tax.`,
    ],
    (p) => [
      "La base taxable et la taxe semblent inversées.",
      `${p.rate} % de ${p.base} ne font pas ${p.tax}, mais l'inverse est juste. I-177 est la base taxable et I-178 la taxe.`,
    ],
  ),
  TAX_MISMATCH: warning(
    (p) => [
      `The tax is ${p.tax}, but ${p.rate}% of ${p.base} is ${p.expected}.`,
      "Check the taxable amount, the rate and the rounding.",
    ],
    (p) => [
      `La taxe est de ${p.tax}, mais ${p.rate} % de ${p.base} font ${p.expected}.`,
      "Vérifiez la base taxable, le taux et l'arrondi.",
    ],
  ),
  TOTAL_MISMATCH: warning(
    (p) => [
      `The total to pay is ${p.total}, but the amount before tax plus taxes is ${p.expected}.`,
      "Check the totals, including the stamp duty.",
    ],
    (p) => [
      `Le total TTC est de ${p.total}, mais le total HT plus les taxes font ${p.expected}.`,
      "Vérifiez les totaux, y compris le timbre fiscal.",
    ],
  ),
  NET_MISMATCH: warning(
    (p) => [
      `The total before tax is ${p.net}, but the lines add up to ${p.expected}.`,
      "Check the line amounts and the total before tax.",
    ],
    (p) => [
      `Le total HT est de ${p.net}, mais la somme des lignes est de ${p.expected}.`,
      "Vérifiez les montants des lignes et le total HT.",
    ],
  ),

  // Things an invoice needs that the schema does not ask for
  NO_ISSUE_DATE: warning(
    () => ["The invoice has no issue date.", "Add a date with the code I-31."],
    () => [
      "La facture n'a pas de date d'émission.",
      "Ajoutez une date avec le code I-31.",
    ],
  ),
  NO_SELLER: warning(
    () => [
      "The invoice does not say who the seller is.",
      "Add a partner with the code I-62.",
    ],
    () => [
      "La facture n'indique pas le vendeur.",
      "Ajoutez un partenaire avec le code I-62.",
    ],
  ),
  NO_BUYER: warning(
    () => [
      "The invoice does not say who the customer is.",
      "Add a partner with the code I-64.",
    ],
    () => [
      "La facture n'indique pas le client.",
      "Ajoutez un partenaire avec le code I-64.",
    ],
  ),
  NO_TOTAL: warning(
    () => [
      "The invoice has no total to pay.",
      "Add an amount with the code I-180.",
    ],
    () => [
      "La facture n'a pas de total TTC.",
      "Ajoutez un montant avec le code I-180.",
    ],
  ),

  // Input of createInvoice
  INPUT_REQUIRED: error(
    () => ["This is required.", "Fill it in."],
    () => ["Ce champ est obligatoire.", "Renseignez-le."],
  ),
  INPUT_TOO_LONG: error(
    (p) => [`This is longer than ${p.max} characters.`, "Shorten it."],
    (p) => [`Ce texte dépasse ${p.max} caractères.`, "Raccourcissez-le."],
  ),
  INPUT_CHARACTERS: error(
    () => [
      "This contains an invisible character that XML cannot carry.",
      "Type the text again instead of pasting it.",
    ],
    () => [
      "Ce texte contient un caractère invisible interdit en XML.",
      "Saisissez le texte au lieu de le coller.",
    ],
  ),
  INPUT_DATE: error(
    () => ["This is not a real date.", "Write it as YYYY-MM-DD: 2026-12-23."],
    () => [
      "Ce n'est pas une date réelle.",
      "Écrivez-la AAAA-MM-JJ : 2026-12-23.",
    ],
  ),
  INPUT_DUE_EARLY: error(
    () => ["The due date is before the issue date.", "Check both dates."],
    () => [
      "L'échéance précède la date d'émission.",
      "Vérifiez les deux dates.",
    ],
  ),
  INPUT_COUNTRY: error(
    () => ["This is not a country code.", "Use two capital letters: TN."],
    () => [
      "Ce n'est pas un code pays.",
      "Utilisez deux lettres majuscules : TN.",
    ],
  ),
  INPUT_QTY: error(
    () => [
      "The quantity must be above zero, with at most 3 decimals.",
      "Check the quantity.",
    ],
    () => [
      "La quantité doit être supérieure à zéro, avec 3 décimales au plus.",
      "Vérifiez la quantité.",
    ],
  ),
  INPUT_AMOUNT: error(
    () => [
      "The amount must be a whole number of millimes, zero or more, within range.",
      "Use tnd(12.5) for 12.500 dinars.",
    ],
    () => [
      "Le montant doit être un nombre entier de millimes, positif ou nul, et rester dans les limites.",
      "Utilisez tnd(12.5) pour 12,500 dinars.",
    ],
  ),
  INPUT_VAT: error(
    () => ["This is not a Tunisian VAT rate.", "Use 0, 7, 13 or 19."],
    () => ["Ce n'est pas un taux de TVA tunisien.", "Utilisez 0, 7, 13 ou 19."],
  ),
} satisfies Record<string, Definition>;

export type IssueCode = keyof typeof MESSAGES;

export interface Place {
  path: string;
  line?: number;
  column?: number;
  value?: string;
}

const cut = (value: string) => {
  const characters = [...value];
  return characters.length > 100
    ? `${characters.slice(0, 99).join("")}…`
    : value;
};

export function makeIssue(
  code: IssueCode,
  place: Place,
  params: Params,
  lang: Lang,
): Issue {
  const definition: Definition = MESSAGES[code];
  const value = place.value === undefined ? undefined : cut(place.value);
  const [message, fix] = definition[lang === "fr" ? "fr" : "en"]({
    ...params,
    ...(value === undefined ? {} : { value }),
  });
  return {
    code,
    severity: definition.severity,
    ...place,
    ...(value === undefined ? {} : { value }),
    message,
    fix,
  };
}
