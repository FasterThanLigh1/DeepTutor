import type { SchemaSupportContactSettings } from "@/contracts/generated/api";
import { apiFetch, apiUrl } from "@/lib/api";
import type { EasyModePreference } from "@/lib/easy-mode";

export type SupportContact = Required<SchemaSupportContactSettings>;

const EASY_MODE_PATH = "/api/settings/easy-mode";
const SUPPORT_CONTACT_PATH = "/api/settings/support-contact";

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return (await response.json()) as T;
}

function putJson(path: string, body: unknown): Promise<Response> {
  return apiFetch(apiUrl(path), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchEasyMode(): Promise<EasyModePreference> {
  return readJson(await apiFetch(apiUrl(EASY_MODE_PATH), { skipAuthRedirect: true }));
}

/** Only the given fields are changed. */
export async function saveEasyMode(
  changes: Partial<EasyModePreference>,
): Promise<EasyModePreference> {
  return readJson(await putJson(EASY_MODE_PATH, changes));
}

export async function fetchSupportContact(): Promise<SupportContact> {
  return readJson(await apiFetch(apiUrl(SUPPORT_CONTACT_PATH)));
}

export async function saveSupportContact(contact: SupportContact): Promise<SupportContact> {
  return readJson(await putJson(SUPPORT_CONTACT_PATH, contact));
}
