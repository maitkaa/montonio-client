import axios, { AxiosError, AxiosInstance } from "axios";
import jwt from "jsonwebtoken";

import { ApiError, ERRORS, MontonioErrorResponse, NetworkError } from "../errors";

export abstract class MontonioBaseClient {
    protected readonly baseUrl: string;
    protected readonly axiosInstance: AxiosInstance;
    protected readonly accessKey: string;
    protected readonly secretKey: string;

    protected constructor(accessKey: string, secretKey: string, baseUrl: string) {
        this.accessKey = accessKey;
        this.secretKey = secretKey;
        this.baseUrl = baseUrl;
        this.axiosInstance = axios.create({ baseURL: baseUrl });
    }

    protected getAuthorizationHeader() {
        const payload = { accessKey: this.accessKey };
        const token = jwt.sign(payload, this.secretKey, { algorithm: "HS256", expiresIn: "10m" });
        return {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        };
    }

    /**
     * Sign a request payload (POST endpoints of the Payments API expect `{ data: token }`).
     */
    protected signPayload(payload: object): string {
        return jwt.sign({ accessKey: this.accessKey, ...payload }, this.secretKey, {
            algorithm: "HS256",
            expiresIn: "10m",
        });
    }

    /**
     * Verify a JWT issued by Montonio with the secret key (HS256 only).
     * Throws `Error(errorMessage)` if the token is missing, malformed, expired or has an invalid signature.
     */
    protected verifyToken<T extends object>(token: unknown, errorMessage: string): T {
        if (typeof token !== "string" || token.length === 0) throw new Error(errorMessage);
        let decoded: string | jwt.JwtPayload;
        try {
            decoded = jwt.verify(token, this.secretKey, { algorithms: ["HS256"] });
        } catch {
            throw new Error(errorMessage);
        }
        if (!decoded || typeof decoded !== "object") throw new Error(errorMessage);
        return decoded as T;
    }

    protected handleAxiosError(error: unknown): never {
        if (axios.isAxiosError(error)) {
            const axiosError = error as AxiosError<MontonioErrorResponse | undefined>;
            if (axiosError.response) {
                const data = axiosError.response.data;
                const rawMessage = data && typeof data === "object" ? data.message : data;
                const message = Array.isArray(rawMessage) ? rawMessage.join(", ") : String(rawMessage ?? "");
                throw new ApiError(
                    `${ERRORS.API_REQUEST_FAILED}${axiosError.message} ${ERRORS.API_MONTONIO_RESPONSE}${message}`,
                    axiosError.response.status,
                    data,
                );
            } else if (axiosError.request) {
                throw new NetworkError(`${ERRORS.NETWORK_ERROR}${axiosError.message}`);
            } else {
                throw new Error(axiosError.message);
            }
        }
        throw error;
    }
}
