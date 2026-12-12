import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  isSyntheticDiagnosisDemoEnabled,
  SyntheticDiagnosisCatalogueDemo
} from "./SyntheticDiagnosisCatalogueDemo";

describe("SyntheticDiagnosisCatalogueDemo", () => {
  it("labels every fixture as synthetic and never presents it as a valid clinical diagnosis", () => {
    render(<SyntheticDiagnosisCatalogueDemo />);

    expect(screen.getByText("SYNTHETIC — NOT A VALID CLINICAL DIAGNOSIS")).toBeInTheDocument();
    expect(screen.getByText(/invented fixture labels only/)).toBeInTheDocument();
    expect(screen.getByText(/does not call an API, persist data/)).toBeInTheDocument();
    expect(screen.getByText(/SYN-ENC-0001/)).toBeInTheDocument();
  });

  it("filters only the fixed synthetic fixture set", () => {
    render(<SyntheticDiagnosisCatalogueDemo />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search synthetic fixtures" }), {
      target: { value: "SYN-DX-0002" }
    });

    expect(screen.getByRole("button", { name: /SYN-DX-0002.*Synthetic test concept 0002/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /SYN-DX-0001/ })).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Synthetic fixture results" })).toBeInTheDocument();
  });

  it("keeps selection in component state and allows it to be cleared", () => {
    render(<SyntheticDiagnosisCatalogueDemo />);

    fireEvent.click(screen.getByRole("button", { name: /SYN-DX-0003.*Synthetic test concept 0003/ }));
    expect(screen.getByRole("status")).toHaveTextContent("SYN-DX-0003 selected for this isolated synthetic sandbox only.");

    fireEvent.click(screen.getByRole("button", { name: "Clear synthetic selection" }));
    expect(screen.getByRole("status")).toHaveTextContent("No synthetic fixture selected.");
  });

  it("enables fixtures only in Development and automated Test modes", () => {
    expect(isSyntheticDiagnosisDemoEnabled({ DEV: true, MODE: "development" })).toBe(true);
    expect(isSyntheticDiagnosisDemoEnabled({ DEV: true, MODE: "test" })).toBe(true);
    expect(isSyntheticDiagnosisDemoEnabled({ DEV: false, MODE: "production" })).toBe(false);
    expect(isSyntheticDiagnosisDemoEnabled({ DEV: false, MODE: "staging" })).toBe(false);
    expect(isSyntheticDiagnosisDemoEnabled({ DEV: true, MODE: "staging" })).toBe(false);
  });
});
