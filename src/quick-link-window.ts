import "./quick-link.css";
import { invoke } from "@tauri-apps/api/core";
import { sourceUrls } from "./contracts";
import { researchIdentifier } from "./research-origin";
import { icon } from "./views-common";

declare global {
  interface Window { quickLinkAppearance?: { english: boolean; opaque: boolean } }
}

const appearance = window.quickLinkAppearance;
const t = (spanish: string, english: string) => appearance?.english ? english : spanish;
document.documentElement.lang = appearance?.english ? "en" : "es";
document.documentElement.classList.toggle("opaque", Boolean(appearance?.opaque));
const main = document.querySelector("main")!;
main.innerHTML = `<form aria-label="${t("Abrir en nabnab", "Open in nabnab")}">
  <img src="${import.meta.env.BASE_URL}emblem.png" alt="" width="19" height="19">
  <input type="text" inputmode="url" maxlength="4096" autocomplete="off" spellcheck="false" autofocus
    aria-label="${t("Enlace o identificador", "Link or identifier")}" placeholder="${t("Pega un enlace o un identificador", "Paste a link or identifier")}" aria-describedby="quick-link-error">
  <div class="quick-link-actions">
    <span id="quick-link-source"></span>
    <button type="submit" aria-label="${t("Analizar enlace", "Analyze link")}" title="${t("Analizar enlace", "Analyze link")}">${icon("arrow")}</button>
  </div>
</form><p id="quick-link-error" role="alert" hidden></p>`;
const input = main.querySelector("input")!;
const error = main.querySelector<HTMLParagraphElement>("#quick-link-error")!;
const form = main.querySelector("form")!;
const submit = main.querySelector("button")!;
const source = main.querySelector<HTMLElement>("#quick-link-source")!;
const invalidInput = () => t("Usa un enlace HTTP o HTTPS, o un identificador de arXiv o Zenodo.", "Use an HTTP or HTTPS link, or an arXiv or Zenodo identifier.");
let closing = false;

function showError(message = "") {
  error.textContent = message;
  error.hidden = !message;
  input.setAttribute("aria-invalid", String(Boolean(message)));
}

async function close(url: string | null) {
  if (closing) return;
  closing = true;
  form.setAttribute("aria-busy", "true");
  submit.disabled = true;
  try { await invoke("quick_link_close", { url }); }
  catch (cause) {
    closing = false;
    form.setAttribute("aria-busy", "false");
    submit.disabled = false;
    showError(String(cause) === "INVALID_QUICK_LINK" ? invalidInput()
      : t("No se pudo abrir nabnab.", "Could not open nabnab."));
    input.focus();
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const research = researchIdentifier(input.value);
  if (research) {
    void close(research.url);
    return;
  }
  const parsed = sourceUrls(input.value);
  if (parsed.invalid || parsed.truncated || parsed.urls.length !== 1) {
    showError(invalidInput());
    input.focus();
    return;
  }
  void close(parsed.urls[0]);
});
input.addEventListener("input", () => {
  if (!error.hidden) showError();
  const research = researchIdentifier(input.value);
  source.textContent = research?.provider ?? "";
  submit.title = research ? t(`Abrir ficha de ${research.provider}`, `Open ${research.provider} record`)
    : t("Analizar enlace", "Analyze link");
  submit.setAttribute("aria-label", submit.title);
});
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && !event.isComposing) { event.preventDefault(); void close(null); }
});
input.focus();
