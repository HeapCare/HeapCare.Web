import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminAnalyticsPanel, computeCollectionRate } from "./AdminAnalyticsPanel";

describe("AdminAnalyticsPanel", () => {
  it("computes collection rate safely", () => {
    expect(computeCollectionRate(0, 0)).toBe(0);
    expect(computeCollectionRate(750, 250)).toBe(75);
    expect(computeCollectionRate(500, 0)).toBe(100);
  });

  it("renders key hospital operations metrics", () => {
    render(
      <AdminAnalyticsPanel
        hospitalName="Sunrise General"
        snapshot={{
          totalPatientsToday: 42,
          waitingCount: 8,
          inProgressCount: 4,
          completedCount: 30,
          revenueCollected: 18500,
          revenuePending: 4500,
          avgWaitMinutes: 14,
          lowStockItems: 3,
        }}
      />
    );

    expect(screen.getByText("Sunrise General — Today")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("14m")).toBeInTheDocument();
    expect(screen.getByText("Collection Rate: 80%")).toBeInTheDocument();
    expect(screen.getByText("Low-stock items need reorder")).toBeInTheDocument();
  });
});
