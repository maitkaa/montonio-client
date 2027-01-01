import { Currency, RefundStatus } from "../enums";

/** Response of `POST /refunds` */
export interface RefundResponse {
    uuid: string;
    amount: number;
    status: `${RefundStatus}`;
    currency: Currency;
    createdAt: string;
    /** e.g. `PARTIAL_REFUND` */
    type: string;
}

export interface CreateRefundOptions {
    /**
     * Idempotency key for the refund request. Reuse the same key when retrying a request so that
     * Montonio does not create a second refund. Defaults to a new random UUID v4 on every call.
     */
    idempotencyKey?: string;
}
