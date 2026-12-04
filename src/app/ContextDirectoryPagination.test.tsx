import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContextDirectoryPagination } from "./ContextDirectoryPagination";

describe("ContextDirectoryPagination", () => {
  it("shows the current directory page and loads the next page on request", () => {
    const onLoadMore = vi.fn();
    render(
      <ContextDirectoryPagination
        page={1}
        totalPages={3}
        totalCount={245}
        itemLabel="hospitals"
        loading={false}
        disabled={false}
        onLoadMore={onLoadMore}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Page 1 of 3 · 245 hospitals total");
    fireEvent.click(screen.getByRole("button", { name: "Load more hospitals" }));
    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("announces loading and prevents duplicate page requests", () => {
    render(
      <ContextDirectoryPagination
        page={1}
        totalPages={2}
        totalCount={120}
        itemLabel="departments"
        loading={true}
        disabled={false}
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Load more departments" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Load more departments" })).toHaveTextContent("Loading more departments…");
  });

  it("shows page failures without hiding the already loaded directory", () => {
    render(
      <ContextDirectoryPagination
        page={1}
        totalPages={2}
        totalCount={120}
        itemLabel="departments"
        loading={false}
        disabled={false}
        error="The next department page could not be loaded."
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("The next department page could not be loaded.");
    expect(screen.getByRole("button", { name: "Load more departments" })).toBeEnabled();
  });

  it("does not show a load-more control after the last page", () => {
    render(
      <ContextDirectoryPagination
        page={2}
        totalPages={2}
        totalCount={120}
        itemLabel="departments"
        loading={false}
        disabled={false}
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: "Load more departments" })).not.toBeInTheDocument();
  });
});
