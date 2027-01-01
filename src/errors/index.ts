export interface MontonioErrorResponse {
    /** Validation errors may come back as a list of messages */
    message: string | string[];
    code?: string;
    [key: string]: unknown;
}

export class ApiError extends Error {
    /** HTTP status code returned by Montonio, if available */
    readonly status?: number;
    /** Raw response body returned by Montonio, if available */
    readonly data?: unknown;

    constructor(message: string, status?: number, data?: unknown) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.data = data;
    }
}

export class NetworkError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "NetworkError";
    }
}

export const ERRORS: { [key: string]: string } = {
    MISSING_OPTIONS: "Missing required parameter: options ",
    API_REQUEST_FAILED: "API request failed: ",
    API_MONTONIO_RESPONSE: "Montonio response: ",
    ORDER_TOKEN_DECODE_FAILED: "Failed to decode order token",
    ORDER_TOKEN_DECODE_WRONG_ACCESS_KEY: "Order token access key does not match the access key provided in the options",
    REFUND_TOKEN_DECODE_FAILED: "Failed to decode refund token",
    REFUND_TOKEN_DECODE_WRONG_ACCESS_KEY: "Refund token access key does not match the access key provided in the options",
    INVALID_AMOUNT_FORMAT: "Invalid amount. It should be a number with up to 2 decimal places.",
    MISSING_ORDER_UUID: "Order UUID is required",
    MISSING_STORE_UUID: "Store UUID is required",
    LIMIT_OVER_MAX: "Limit is over the maximum allowed value of 150",
    MISSING_PAYOUT_UUID: "Payout UUID is required",
    MISSING_PAYOUT_TYPE: "Payout type is required",
    NETWORK_ERROR: "Network error",
    INVALID_HIRE_PURCHASE_AMOUNT: "Invalid amount for HirePurchase. Amount must be between 100€ and 10000€.",
    INVALID_BNPL_AMOUNT_PERIOD_1: "Invalid amount for Bnpl period 1. Amount must be between 30€ and 800€.",
    INVALID_BNPL_AMOUNT_PERIOD_2_3: "Invalid amount for Bnpl period 2 or 3. Amount must be between 75€ and 2500€.",
    INVALID_BNPL_PERIOD: "Invalid period for Bnpl. Period must be 1, 2 or 3.",
    INVALID_CURRENCY: "Invalid currency. The only supported currency is PLN.",
    INVALID_EXPIRES_IN: "Invalid expiresIn. It must be a whole number of minutes between 5 and 44640.",
    INVALID_IDEMPOTENCY_KEY: "Invalid idempotency key. It must be a non-empty string.",
    PAYMENT_LINK_MERCHANT_REFERENCE_ONE_TIME: "merchantReference can only be used with one_time payment links (type: PaymentLinkType.OneTime).",
    PAYMENT_LINK_SHIPPING_REQUIREMENTS: "showShippingOptions requires askAdditionalInfo: true and a customerCountry.",
    INVALID_PAYMENT_LINK_EXPIRES_AT: "Invalid expiresAt. Provide an ISO 8601 string or a valid Date.",
    MISSING_SHIPMENT_IDS: "At least one shipment ID is required",
    TOO_MANY_SHIPMENT_IDS: "A label file can contain at most 100 shipments",
    MISSING_ID: "ID is required",
    LABEL_FILE_NOT_READY: "Label file is not ready. Use createLabelFile() and getLabelFile() (or the labelFile.ready webhook) to get the label URL. ",
    SHIPPING_WEBHOOK_MISSING_PAYLOAD: "Shipping webhook body does not contain a payload token",
    SHIPPING_WEBHOOK_DECODE_FAILED: "Failed to decode shipping webhook token",
};
