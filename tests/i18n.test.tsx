import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../src/App";
import { listTemplates, listWalks, saveTemplate } from "../src/db";
import { detectLang, setLang } from "../src/i18n";
import { en } from "../src/messages/en";
import { fr } from "../src/messages/fr";
import { allItems, rangeText, type Template } from "../src/model";
import { builtInTemplates, localize, validateTemplate } from "../src/templates";

afterEach(() => {
  cleanup();
  setLang("en");
  history.replaceState(null, "", "/");
});

const two: Template = {
  id: "two",
  name: "Kiosk",
  sections: [
    {
      title: "Front",
      items: [
        { id: "a", text: "Lights on" },
        { id: "b", text: "Radio on" },
      ],
    },
  ],
  translations: { fr: { name: "Kiosque", sections: ["Avant"], items: { a: "Lumières allumées" } } },
};

describe("language", () => {
  it("uses the manual choice, then the browser, then English", () => {
    expect(detectLang("fr", ["en-CA"])).toBe("fr");
    expect(detectLang(null, ["de-DE", "fr-CA", "en"])).toBe("fr");
    expect(detectLang("xx", ["de"])).toBe("en");
    expect(detectLang("toString", [])).toBe("en");
  });

  it("has a French text of its own for every message", () => {
    const same = (Object.keys(en) as (keyof typeof en)[]).filter((k) => typeof en[k] === "string" && en[k] === fr[k]);
    expect(same).toEqual(["note"]);
    setLang("fr");
    expect(rangeText({ min: 0.5, max: 4, unit: "°C" })).toBe("de 0,5 à 4 °C");
  });
});

describe("checklist translations", () => {
  it("translates every item of the built-in checklists", () => {
    for (const t of builtInTemplates) {
      const french = localize(t, "fr");
      expect(french).not.toHaveProperty("translations");
      expect(french.name).not.toBe(t.name);
      const english = allItems(t);
      allItems(french).forEach((item, i) => {
        expect(item.text).not.toBe(english[i].text);
        expect({ ...item, text: "" }).toEqual({ ...english[i], text: "" });
      });
    }
  });

  it("falls back to the main text, and refuses translations that do not fit", () => {
    expect(allItems(localize(validateTemplate(two), "fr")).map((i) => i.text)).toEqual([
      "Lumières allumées",
      "Radio on",
    ]);
    const withFr = (frText: unknown) => () => validateTemplate({ ...two, translations: { fr: frText } });
    expect(withFr({ sections: ["Avant", "Extra"] })).toThrow(/one title for each of the 1 sections/);
    expect(withFr({ items: { c: "Rien" } })).toThrow(/item "c"/);
    expect(withFr({ items: { a: 5 } })).toThrow(/item "a"/);
    expect(withFr("Kiosque")).toThrow(/"fr" is not valid/);
    expect(validateTemplate({ ...two, translations: { de: { name: "Kiosk" } } }).translations).toEqual({});
  });
});

it("switches the app to French and starts a walk in French", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.selectOptions(await screen.findByLabelText("Language"), "Français");
  expect(document.documentElement.lang).toBe("fr");
  await user.selectOptions(screen.getByLabelText("Liste de vérification"), "Fermeture du magasin");
  await user.type(screen.getByLabelText("Magasin"), "Démo 1");
  await user.type(screen.getByLabelText("Votre nom ou vos initiales"), "AB");
  await user.click(screen.getByRole("button", { name: "Commencer" }));
  await screen.findByRole("heading", { level: 1, name: "Fermeture du magasin" });
  await user.click(screen.getByRole("button", { name: "Terminer la tournée" }));
  expect(screen.getByRole("link", { name: /^Sans réponse.: Caisses comptées/ })).toBeTruthy();
  expect((await listWalks())[0].sections[1].title).toBe("Caisse");
});

it("warns before an edit drops the other language", async () => {
  await saveTemplate(two);
  setLang("fr");
  history.replaceState(null, "", "/#checklist/edit/two");
  render(<App />);
  expect(await screen.findByText(/plusieurs langues/)).toBeTruthy();
  await userEvent.setup().click(screen.getByRole("button", { name: "Enregistrer la liste" }));
  await screen.findByRole("button", { name: "Modifier Kiosque" });
  expect(await listTemplates()).toEqual([localize(two, "fr")]);
});
