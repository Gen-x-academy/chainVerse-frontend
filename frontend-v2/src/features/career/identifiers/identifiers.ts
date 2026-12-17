import { CAREER_ROLES } from "../shared/workflow";
import type { CareerScreenConfig } from "../shared/CareerScreen";

export const ID_PREFIXES = {
  profile: "prf", employer: "emp", opportunity: "opp", application: "app",
  interview: "int", offer: "ofr", placement: "plc", correlation: "cor",
} as const;

export type IdKind = keyof typeof ID_PREFIXES;

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const BODY_LENGTH = 26;

function checkChar(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) sum = (sum + ALPHABET.indexOf(body[i]) * (i + 1)) % 31;
  return ALPHABET[sum];
}

/** 130 random bits plus a check character. Requires Web Crypto. */
export function newPublicId(kind: IdKind): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(BODY_LENGTH));
  const body = Array.from(bytes, (byte) => ALPHABET[byte & 31]).join("");
  return `${ID_PREFIXES[kind]}_${body}${checkChar(body)}`;
}

export function parsePublicId(id: string): { kind: IdKind } | null {
  const match = /^([a-z]{3})_([0-9a-z]{27})$/.exec(id);
  if (!match) return null;
  const kind = (Object.keys(ID_PREFIXES) as IdKind[]).find((k) => ID_PREFIXES[k] === match[1]);
  const body = match[2].slice(0, BODY_LENGTH);
  if (!kind || [...body].some((c) => !ALPHABET.includes(c))) return null;
  return checkChar(body) === match[2][BODY_LENGTH] ? { kind } : null;
}

export const config: CareerScreenConfig = {
  resource: "identifiers",
  title: "Career identifiers",
  description: "Public ids are random and opaque; internal ids stay on the server.",
  viewRoles: CAREER_ROLES,
  createRoles: ["administrator", "moderator"],
  createLabel: "Trace identifier",
  fields: [{ name: "publicId", label: "Public id", type: "text", required: true }],
  validate: (values) => (parsePublicId(String(values.publicId)) ? [] : ["That is not a valid career identifier."]),
  summary: (record) => [String(record.publicId), `Correlation: ${String(record.correlationId ?? "none")}`],
  emptyText: "No identifiers have been traced.",
};
