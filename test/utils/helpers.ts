import jwt from "jsonwebtoken";

export const ACCESS_KEY = "testAccessKey";
export const SECRET_KEY = "testSecretKey";

/**
 * Verify and decode the `{ data: token }` body that the Payments API client POSTs.
 */
export function decodeSignedBody(body: unknown): Record<string, unknown> {
    const token = (body as { data: string }).data;
    return jwt.verify(token, SECRET_KEY, { algorithms: ["HS256"] }) as Record<string, unknown>;
}

/**
 * Verify and decode a `Bearer <token>` Authorization header.
 */
export function decodeBearer(header: string | string[] | undefined): Record<string, unknown> {
    const value = Array.isArray(header) ? header[0] : header;
    const token = (value ?? "").replace(/^Bearer /, "");
    return jwt.verify(token, SECRET_KEY, { algorithms: ["HS256"] }) as Record<string, unknown>;
}
