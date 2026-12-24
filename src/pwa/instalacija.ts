// Instalacija kao aplikacija, rad bez interneta i obavijest o novoj verziji.
import { h } from "../ui/dom";

declare const __OZNAKA__: string;
interface PozivInstalacije extends Event { prompt(): Promise<void>; readonly userChoice: Promise<{ readonly outcome: "accepted" | "dismissed" }> }

const SAT = 3_600_000;
const instalirana = (): boolean => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
// iPad se predstavlja kao Mac, pa ga odaje ekran na dodir.
const jeIos = (): boolean => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function pokreniPwa(mjesto: HTMLElement, toast: (msg: string) => void): void {
  const instaliraj = h("button", { type: "button", className: "ghost", hidden: true }, "Instaliraj aplikaciju");
  const nova = h("button", { type: "button", className: "primary", hidden: true }, "Nova verzija: osvježi");
  const veza = h("small", { hidden: navigator.onLine }, "Bez interneta: radi iz sačuvane kopije");
  mjesto.append(nova, instaliraj, veza);
  nova.onclick = () => location.reload();
  addEventListener("online", () => { veza.hidden = true; });
  addEventListener("offline", () => { veza.hidden = false; });

  let poziv: PozivInstalacije | null = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); poziv = e as PozivInstalacije; instaliraj.hidden = false; });
  addEventListener("appinstalled", () => { instaliraj.hidden = true; toast("Aplikacija je instalirana."); });
  if (jeIos() && !instalirana()) instaliraj.hidden = false;
  instaliraj.onclick = async () => {
    if (!poziv) return toast("U Safariju otvori Podijeli, pa izaberi „Dodaj na početni ekran“.");
    await poziv.prompt();
    poziv = null; // preglednik dozvoljava samo jedan poziv po događaju
    instaliraj.hidden = true;
  };
  // Unos postoji samo u ovom pregledniku: traži se da ga ne briše kad ponestane prostora.
  if (instalirana()) void navigator.storage?.persist?.().catch(() => false);

  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (e: MessageEvent<{ oznaka?: string } | null>) => {
    if (e.data?.oznaka) nova.hidden = e.data.oznaka === __OZNAKA__;
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => {
    let zadnja = Date.now();
    // Instalirana aplikacija danima ostaje otvorena, pa se nova verzija traži pri povratku u nju.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || Date.now() - zadnja < SAT) return;
      zadnja = Date.now();
      r.update().catch(() => { /* nema mreže */ });
    });
  }).catch(() => { /* bez kopije aplikacija radi samo uz internet */ });
}
