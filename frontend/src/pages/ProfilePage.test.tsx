import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ProfilePage } from "./ProfilePage";

const USER_ID = "523e4567-e89b-12d3-a456-426614174000";

function makeFakeJwt(role?: string): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload: Record<string, unknown> = { sub: USER_ID, exp, type: "login" };
  if (role) payload.role = role;
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${header}.${body}.sig`;
}

function renderProfile(token: string) {
  return render(
    <MemoryRouter>
      <ProfilePage token={token} onChanged={() => {}} onLogout={() => {}} />
    </MemoryRouter>
  );
}

describe("ProfilePage invite card", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/v1/users") {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url === `/api/v1/users/${USER_ID}`) {
        return new Response(JSON.stringify({ id: USER_ID, name: "Pat" }), { status: 200 });
      }
      if (url === `/api/v1/users/${USER_ID}/performance`) {
        return new Response(
          JSON.stringify({ lifter_id: USER_ID, squat: 1, bench: 1, deadlift: 1, total: 3 }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    });
  });

  it("shows the Invite Links card to an admin", async () => {
    renderProfile(makeFakeJwt("Admin"));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Invite Links" })
    ).toBeInTheDocument();
    expect(screen.getByText("User Management")).toBeInTheDocument();
  });

  it("does not show the Invite Links card to a normal user", async () => {
    renderProfile(makeFakeJwt());

    await screen.findByLabelText(/display name/i);
    expect(screen.queryByRole("heading", { name: "Invite Links" })).not.toBeInTheDocument();
  });
});

import { fireEvent } from "@testing-library/react";

describe("ProfilePage bodyweight", () => {
  function mockProfile(bodyweight?: number) {
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === `/api/v1/users/${USER_ID}`) {
        return new Response(JSON.stringify({ id: USER_ID, name: "Pat" }), { status: 200 });
      }
      if (url === `/api/v1/users/${USER_ID}/performance`) {
        return new Response(
          JSON.stringify({ lifter_id: USER_ID, squat: 100, bench: 80, deadlift: 120, total: 300, bodyweight }),
          { status: 200 }
        );
      }
      if (url === `/api/v1/users/${USER_ID}/updatePerformance` && init?.method === "PUT") {
        return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });
  }

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("loads bodyweight in lbs from performance", async () => {
    mockProfile(180);
    renderProfile(makeFakeJwt());

    const field = await screen.findByLabelText("Bodyweight (lbs)");
    expect(field).toHaveValue(180);
    expect(field).toHaveAttribute("id", "profile-bodyweight");
    expect(field).toHaveAttribute("type", "number");
    expect(field).toHaveAttribute("min", "0");
    expect(field).toHaveAttribute("max", "9999");
    expect(field).toHaveAttribute("step", "1");
    expect(screen.getByText("0 means not set")).toBeInTheDocument();
  });

  it("shows zero when an older performance response omits bodyweight", async () => {
    mockProfile();
    renderProfile(makeFakeJwt());

    expect(await screen.findByLabelText("Bodyweight (lbs)")).toHaveValue(0);
  });

  it("submits the edited bodyweight in the PUT body", async () => {
    const fetchMock = mockProfile(180);
    const token = makeFakeJwt();
    renderProfile(token);

    const field = await screen.findByLabelText("Bodyweight (lbs)");
    fireEvent.change(field, { target: { value: "185" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Profile and lifts updated!");
    expect(fetchMock).toHaveBeenCalledWith(`/api/v1/users/${USER_ID}/updatePerformance`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: "Pat", bodyweight: 185, squat: 100, bench: 80, deadlift: 120 }),
    });
  });

  it.each([-5, 10000, 180.5])("rejects invalid bodyweight %s without sending an update", async (value) => {
    const fetchMock = mockProfile(180);
    renderProfile(makeFakeJwt());

    const field = await screen.findByLabelText("Bodyweight (lbs)");
    fireEvent.change(field, { target: { value: String(value) } });
    // Submit directly so application validation is exercised independently of native constraints.
    fireEvent.submit(field.closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Bodyweight must be a whole number between 0 and 9999."
    );
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });
});
