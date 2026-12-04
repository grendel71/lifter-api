import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UserManagementPanel } from "./UserManagementPanel";

function jwt(sub: string) {
  const b = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "");
  return `${b({ alg: "none" })}.${b({ sub, role: "Admin", type: "login", exp: Math.floor(Date.now() / 1000) + 3600 })}.x`;
}

describe("UserManagementPanel bodyweight", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows bodyweight and sends an edited value", async () => {
    const calls: { url: string; body?: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body as string | undefined });
      if (url === "/api/v1/users") return new Response(JSON.stringify([{ id: "u1", name: "Alice" }]));
      if (url === "/api/v1/users/u1/performance")
        return new Response(JSON.stringify({ lifter_id: "u1", squat: 100, bench: 80, deadlift: 120, bodyweight: 185, total: 300 }));
      return new Response(JSON.stringify({ status: "ok" }));
    }));
    const user = userEvent.setup();
    render(<UserManagementPanel token={jwt("admin")} onChanged={() => {}} onLogout={() => {}} />);

    expect(await screen.findByText("185")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit Alice" }));
    const input = screen.getByLabelText("Manage bodyweight");
    expect(input).toHaveValue(185);
    await user.clear(input);
    await user.type(input, "190");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.getByText("190")).toBeInTheDocument());
    const put = calls.find((c) => c.url.endsWith("/updatePerformance"))!;
    expect(JSON.parse(put.body!)).toMatchObject({ bodyweight: 190 });
  });

  it("rejects an invalid bodyweight without a request", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/v1/users") return new Response(JSON.stringify([{ id: "u1", name: "Alice" }]));
      return new Response(JSON.stringify({ lifter_id: "u1", squat: 1, bench: 1, deadlift: 1, bodyweight: 0, total: 3 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<UserManagementPanel token={jwt("admin")} onChanged={() => {}} onLogout={() => {}} />);
    await screen.findByText("Alice");
    await user.click(screen.getByRole("button", { name: "Edit Alice" }));
    const input = screen.getByLabelText("Manage bodyweight");
    await user.clear(input);
    await user.type(input, "-5");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Bodyweight must be a whole number between 0 and 9999.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/updatePerformance"))).toBe(false);
  });

  it("shows DOTS in its own column, with a dash when unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/v1/users")
        return new Response(JSON.stringify([{ id: "u1", name: "Alice" }, { id: "u2", name: "Bob" }]));
      const dots = url.includes("u1") ? 321.45 : null;
      const bodyweight = url.includes("u1") ? 185 : 0;
      return new Response(JSON.stringify({ lifter_id: "x", squat: 1, bench: 1, deadlift: 1, bodyweight, dots, total: 3 }));
    }));
    render(<UserManagementPanel token={jwt("admin")} onChanged={() => {}} onLogout={() => {}} />);
    expect(await screen.findByText("321.45")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "DOTS" })).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
