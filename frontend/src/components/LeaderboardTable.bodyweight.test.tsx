import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LeaderboardTable } from "./LeaderboardTable";

describe("LeaderboardTable bodyweight detail", () => {
  it.each([180, 0, undefined])("shows %s as lbs only in the expanded detail row", async (bodyweight) => {
    const user = userEvent.setup();
    const { container } = render(
      <LeaderboardTable
        entries={[{ id: "u1", name: "Pat", bodyweight, squat: 100, bench: 80, deadlift: 120, total: 300 }]}
        currentUserId={null}
        loading={false}
        error={null}
        onRefresh={() => {}}
      />
    );

    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Rank", "Lifter", "Squat", "Bench", "Deadlift", "Total",
    ]);
    expect(screen.queryByText("Bodyweight")).not.toBeInTheDocument();
    expect(screen.queryByText(`${bodyweight ?? 0} lbs`)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Pat" }));

    const detail = container.querySelector(".detail-row") as HTMLElement;
    expect(within(detail).getByText("Bodyweight")).toBeInTheDocument();
    expect(within(detail).getByText(`${bodyweight ?? 0} lbs`)).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
    expect(screen.getByText("300")).toBeInTheDocument();
  });
});
