import "./quick-link.css";
import { invoke } from "@tauri-apps/api/core";
import { sourceUrls } from "./contracts";
import { icon } from "./views-common";

declare global {
  interface Window { quickLinkAppearance?: { english: boolean; opaque: boolean } }
}

const appearance = window.quickLinkAppearance;
const t = (spanish: string, english: string) => appearance?.english ? english : spanish;
document.documentElement.lang = appearance?.english ? "en" : "es";
document.documentElement.classList.toggle("opaque", Boolean(appearance?.opaque));
const main = document.querySelector("main")!;
main.innerHTML = `<form aria-label="${t("Abrir enlace en nabnab", "Open link in nabnab")}">
  <img src="${import.meta.env.BASE_URL}emblem.png" alt="" width="19" height="19">
  <input type="text" inputmode="url" maxlength="4096" autocomplete="off" spellcheck="false" autofocus
    aria-label="${t("Enlace", "Link")}" placeholder="${t("Pega un enlace", "Paste a link")}" aria-describedby="quick-link-error">
  <button type="submit" aria-label="${t("Analizar enlace", "Analyze link")}" title="${t("Analizar enlace", "Analyze link")}">${icon("arrow")}</button>
</form><p id="quick-link-error" role="alert" hidden></p>`;
const input = main.querySelector("input")!;
const error = main.querySelector<HTMLParagraphElement>("#quick-link-error")!;
const form = main.querySelector("form")!;
let closing = false;

function showError(message = "") {
  error.textContent = message;
  error.hidden = !message;
  input.setAttribute("aria-invalid", String(Boolean(message)));
}

async function close(url: string | null) {
  if (closing) return;
  closing = true;
  try { await invoke("quick_link_close", { url }); }
  catch (cause) {
    closing = false;
    showError(String(cause) === "INVALID_QUICK_LINK" ? t("Pega un enlace HTTP o HTTPS.", "Paste an HTTP or HTTPS link.")
      : t("No se pudo abrir nabnab.", "Could not open nabnab."));
    input.focus();
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const parsed = sourceUrls(input.value);
  if (parsed.invalid || parsed.truncated || parsed.urls.length !== 1) {
    showError(t("Pega un enlace HTTP o HTTPS.", "Paste an HTTP or HTTPS link."));
    input.focus();
    return;
  }
  void close(parsed.urls[0]);
});
input.addEventListener("input", () => { if (!error.hidden) showError(); });
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && !event.isComposing) { event.preventDefault(); void close(null); }
});
input.focus();
