import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

vi.mock("../lib/api", async () => {
  const actual = await vi.importActual("../lib/api");
  return { ...actual, api: vi.fn(), getToken: () => null, setToken: vi.fn() };
});

import { api, ApiError } from "../lib/api";
import { AuthProvider } from "../lib/auth";
import AuthPage from "../pages/AuthPage";

const setup = () => render(<MemoryRouter><AuthProvider><AuthPage /></AuthProvider></MemoryRouter>);

describe("AuthPage", () => {
  it("shows server errors on a failed login", async () => {
    api.mockRejectedValueOnce(Object.assign(new Error("Invalid email or password"), { status: 401 }));
    setup();
    await userEvent.type(screen.getByLabelText("Email"), "a@b.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrongpass");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password"));
  });
  it("switches to registration with a currency choice", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.getByLabelText("Base currency")).toBeInTheDocument();
    expect(ApiError).toBeDefined();
  });
});
