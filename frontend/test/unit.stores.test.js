import { act, renderHook } from "@testing-library/react";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { useAuthStore } from "../src/stores/authStore.js";
import { envelope, server } from "./server.js";

/**
 * Ciclo de sesión del store de autenticación con el
 * contrato real del backend.
 */

afterEach(() => {
  act(() => {
    useAuthStore.setState({
      token: null,
      user: null,
      status: "idle",
      error: null,
    });
  });
  localStorage.clear();
});

describe("authStore (unitario)", () => {
  it("inicia sesión con el contrato del backend y la cierra", async () => {
    server.use(
      http.post("*/api/v1/auth/login", () =>
        envelope({
          token: "token-de-prueba",
          user: {
            id_user: 7,
            name: "Ana",
            surname: "Prueba",
            email: "ana@prueba.es",
            role: "NEIGHBOR",
            id_community: 1,
            housing: "3-B",
          },
        }),
      ),
    );
    const { result } = renderHook(() => useAuthStore());

    await act(async () => {
      await result.current.login({ email: "ana@prueba.es", password: "x" });
    });

    expect(result.current.status).toBe("authenticated");
    expect(result.current.token).toBe("token-de-prueba");
    expect(result.current.user.name).toBe("Ana");

    act(() => {
      result.current.logout();
    });
    expect(result.current.token).toBeNull();
    expect(result.current.status).toBe("idle");
  });
});
