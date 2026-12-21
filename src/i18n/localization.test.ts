import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, readLocale, setLocale, translate } from "./localization";

describe("localization foundation", () => {
  beforeEach(() => localStorage.clear());
  it("defaults safely and rejects unsupported stored values", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "fr-FR");
    expect(readLocale()).toBe(DEFAULT_LOCALE);
  });
  it("persists supported locale and updates document language", () => {
    setLocale("mr-IN");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("mr-IN");
    expect(document.documentElement.lang).toBe("mr-IN");
  });
  it("returns approved regional-language shell resources", () => {
    expect(translate("hi-IN", "brand.subtitle")).toBe("अस्पताल कार्यक्षेत्र");
    expect(translate("mr-IN", "session.signOut")).toBe("साइन आउट");
  });
});
