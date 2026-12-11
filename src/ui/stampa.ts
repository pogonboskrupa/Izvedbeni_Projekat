import { preuzmi } from "../download";
import { wordBlob } from "../print/docx";
import { htmlObrazac } from "../print/html";
import { obrazac, sistemZa, type Obrazac } from "../print/model";
import { izmijeni, stanje, taksacijaZa, type Ctx } from "./context";
import { h } from "./dom";

export function stampa(ctx: Ctx): HTMLElement {
  const { odsjek: o } = ctx;
  const sistem = h("input", { id: "sistem", type: "text", maxLength: 60, value: stanje(ctx).sistem ?? sistemZa(o.gk), size: 28 });
  sistem.onchange = () => izmijeni(ctx, (s) => ({ ...s, sistem: sistem.value.trim() }));

  const pripremi = (): Obrazac => {
    const t = taksacijaZa(ctx.data, o, stanje(ctx));
    if (t.upozorenja.length) ctx.toast(`Obrazac ima ${t.upozorenja.length} upozorenja iz kontrola. Provjeri ih prije potpisivanja.`);
    return obrazac(o, t, sistem.value.trim());
  };
  const direktno = h("button", { type: "button", className: "primary" }, "Štampaj");
  direktno.onclick = () => {
    document.getElementById("print")!.replaceChildren(...htmlObrazac(pripremi()));
    document.body.classList.add("printing");
    addEventListener("afterprint", () => document.body.classList.remove("printing"), { once: true });
    print();
  };
  const word = h("button", { type: "button", className: "ghost" }, "Preuzmi Word");
  word.onclick = async () => {
    word.disabled = true;
    try {
      preuzmi(`Taksacioni elementi GJ${o.gjBr} odjel ${o.odjel.replace(/\//g, "-")} odsjek ${o.odsjek}.docx`, await wordBlob(pripremi()));
    } catch {
      ctx.toast("Word fajl nije napravljen. Pokušaj ponovo.");
    } finally {
      word.disabled = false;
    }
  };
  return h("div", { className: "stampa" }, h("label", {}, "Sistem gospodarenja ", sistem), h("span", {}, word, " ", direktno));
}
