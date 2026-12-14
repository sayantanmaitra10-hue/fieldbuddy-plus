import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Login from "@/pages/Login";

const authMocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    signIn: authMocks.signIn,
    signUp: authMocks.signUp,
    requestPasswordReset: authMocks.requestPasswordReset,
  }),
}));

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );
}

describe("employee login and registration", () => {
  beforeEach(() => {
    authMocks.signIn.mockReset();
    authMocks.signUp.mockReset();
    authMocks.requestPasswordReset.mockReset();
    authMocks.signIn.mockResolvedValue(undefined);
    authMocks.signUp.mockResolvedValue(undefined);
    authMocks.requestPasswordReset.mockResolvedValue(undefined);
  });

  it("shows email and password fields for login", () => {
    renderLogin();
    expect(screen.getByRole("heading", { name: "Sign in to your workspace" })).toBeInTheDocument();
    expect(screen.getByLabelText("Work email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("does not submit registration when the passwords do not match", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Test Employee" } });
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "employee@example.com" } });
    const passwordInputs = screen.getAllByLabelText(/password/i);
    fireEvent.change(passwordInputs[0], { target: { value: "SecurePass123" } });
    fireEvent.change(passwordInputs[1], { target: { value: "DifferentPass123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The passwords do not match");
    expect(authMocks.signUp).not.toHaveBeenCalled();
  });

  it("registers with the chosen password and displays the single-email instruction", async () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Test Employee" } });
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "employee@example.com" } });
    const passwordInputs = screen.getAllByLabelText(/password/i);
    fireEvent.change(passwordInputs[0], { target: { value: "SecurePass123" } });
    fireEvent.change(passwordInputs[1], { target: { value: "SecurePass123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(authMocks.signUp).toHaveBeenCalledWith(
      "employee@example.com",
      "SecurePass123",
      "Test Employee",
    ));
    expect(await screen.findByRole("status")).toHaveTextContent("one verification email");
  });

  it("signs in using the work email and password", async () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "employee@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "SecurePass123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(authMocks.signIn).toHaveBeenCalledWith(
      "employee@example.com",
      "SecurePass123",
    ));
  });
  it("requests one password reset email for the entered address", async () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "admin@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => expect(authMocks.requestPasswordReset).toHaveBeenCalledTimes(1));
    expect(authMocks.requestPasswordReset).toHaveBeenCalledWith("admin@example.com");
    expect(await screen.findByRole("status")).toHaveTextContent("password reset link has been sent");
  });

});
