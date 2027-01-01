import { randomUUID } from "node:crypto";

import qs from "qs";

import { MontonioBaseClient } from "../base";
import { Currency, PaymentLinkType, PaymentMethod, PaymentStatus, PayoutOutputType } from "../enums";
import { ERRORS } from "../errors";
import {
    CreateRefundOptions,
    Order,
    OrderResponse,
    PaymentDetails,
    PaymentLinkOptions,
    PaymentLinkResponse,
    PaymentMethods,
    PaymentMethodsResponse,
    Payout,
    PayoutExportResponse,
    PayoutsResponse,
    QueryParams,
    RefundResponse,
    RefundWebhookPayload,
    SessionResponse,
    StoreBalanceResponse,
} from "../types";


/**
 * Montonio API client options
 */
export interface MontonioClientOptions {
    accessKey: string;
    secretKey: string;
    sandbox?: boolean; // Optional, defaults to true
    url?: string; // Optional, overrides sandbox logic
    endpoints?: { [key: string]: string }; // Optional, overrides some default endpoints (merged with the defaults)
    storeUuid?: string; // Optional, for store payout statistics
}

const DEFAULT_ENDPOINTS: { [key: string]: string } = {
    getPaymentMethods: "/stores/payment-methods",
    createOrder: "/orders",
    refundOrder: "/refunds",
    storeBalances: "/store-balances",
    paymentLinks: "/payment-links",
    sessions: "/sessions",
};

/**
 * Montonio API client
 */
export class MontonioClient extends MontonioBaseClient {
    private readonly endpoints: { [key: string]: string };
    private readonly storeUuid?: string;

    constructor(options: MontonioClientOptions) {
        if (!options || !options.accessKey || !options.secretKey) {
            throw new Error(ERRORS.MISSING_OPTIONS);
        }

        const { accessKey, secretKey, sandbox, url, endpoints, storeUuid } = options;

        const baseUrl = url ?? (sandbox !== false
            ? "https://sandbox-stargate.montonio.com/api"
            : "https://stargate.montonio.com/api");

        super(accessKey, secretKey, baseUrl);

        this.endpoints = { ...DEFAULT_ENDPOINTS, ...endpoints };
        this.storeUuid = storeUuid;
    }

    /**
     * Get available payment methods
     * @returns Payment methods
     */
    async getPaymentMethods(): Promise<PaymentMethods> {
        try {
            const response = await this.axiosInstance.get<PaymentMethodsResponse>(this.endpoints.getPaymentMethods,
                this.getAuthorizationHeader(),
            );

            return response.data.paymentMethods;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Create an order in Montonio
     * @param orderData - Order data
     * @returns Payment URL
     */
    async createOrder(orderData: Order): Promise<string> {
        const order = await this.createOrderWithDetails(orderData);
        return order.paymentUrl as string;
    }

    /**
     * Create an order in Montonio and return the full created order, including its `uuid`
     * (needed for `getOrder()` and `createRefund()`) and `paymentUrl`.
     * @param orderData - Order data
     * @returns Created order
     */
    async createOrderWithDetails(orderData: Order): Promise<OrderResponse> {
        try {
            this.validateOrderData(orderData);

            const token = this.signPayload(orderData);
            const response = await this.axiosInstance.post<OrderResponse>(this.endpoints.createOrder, { data: token });

            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    private validateOrderData(orderData: Order): void {
        const { payment } = orderData;

        // Check if payment method is HirePurchase
        if (payment.method === PaymentMethod.HirePurchase) {
            if (payment.amount < 100 || payment.amount > 10000) {
                throw new Error(ERRORS.INVALID_HIRE_PURCHASE_AMOUNT);
            }
        }

        // Check if payment method is Blik and currency is PLN
        if (payment.method === PaymentMethod.Blik) {
            if (payment.currency !== Currency.PLN) {
                throw new Error(ERRORS.INVALID_CURRENCY);
            }
        }

        // Check if payment method is Bnpl
        if (payment.method === PaymentMethod.Bnpl && payment.methodOptions && "period" in payment.methodOptions) {
            const period = payment.methodOptions.period;
            const amount = payment.amount;

            if (![1, 2, 3].includes(period)) {
                throw new Error(ERRORS.INVALID_BNPL_PERIOD);
            }

            if (period === 1 && (amount < 30 || amount > 800)) {
                throw new Error(ERRORS.INVALID_BNPL_AMOUNT_PERIOD_1);
            } else if ((period === 2 || period === 3) && (amount < 75 || amount > 2500)) {
                throw new Error(ERRORS.INVALID_BNPL_AMOUNT_PERIOD_2_3);
            }
        }

        if (orderData.expiresIn !== undefined) {
            const { expiresIn } = orderData;
            if (!Number.isInteger(expiresIn) || expiresIn < 5 || expiresIn > 44640) {
                throw new Error(ERRORS.INVALID_EXPIRES_IN);
            }
        }
    }

    /**
     * Create a session for embedded card payments (`POST /sessions`).
     * Pass the returned `uuid` to the Montonio JS SDK and as `sessionUuid` when creating the order.
     * @returns Session UUID
     */
    async createSession(): Promise<SessionResponse> {
        try {
            const token = this.signPayload({});
            const response = await this.axiosInstance.post<SessionResponse>(this.endpoints.sessions, { data: token });
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Validate order with order token
     * @param orderToken - Order token
     * @returns Order data
     */
    // eslint-disable-next-line @typescript-eslint/require-await
    async validateOrder(orderToken: string): Promise<PaymentDetails> {
        const decoded = this.verifyToken<PaymentDetails>(orderToken, ERRORS.ORDER_TOKEN_DECODE_FAILED);
        if (decoded.accessKey !== this.accessKey) throw new Error(ERRORS.ORDER_TOKEN_DECODE_WRONG_ACCESS_KEY);
        return decoded;
    }


    /**
     * Check if an order has been paid
     * @param orderToken - Order token
     * @returns True if the order has been paid
     */
    async isOrderPaid(orderToken: string): Promise<boolean> {
        const order = await this.validateOrder(orderToken);
        return order.paymentStatus === PaymentStatus.PAID;
    }

    /**
     * Get order data
     * @param orderUuid - Order UUID
     * @returns Order data
     */
    async getOrder(orderUuid: string): Promise<OrderResponse> {
        try {
            const response = await this.axiosInstance.get<OrderResponse>(`/orders/${encodeURIComponent(orderUuid)}`,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Create a refund for an order
     * @param orderUuid - Order UUID
     * @param amount - Refund amount (up to 2 decimal places)
     * @param options - Optional settings. Pass your own `idempotencyKey` (and store it) so that retrying a
     * failed request does not create a second refund. Defaults to a new random UUID on every call.
     * @returns Refund data
     */
    async createRefund(orderUuid: string, amount: number, options?: CreateRefundOptions): Promise<RefundResponse> {
        try {
            if (parseFloat(amount.toFixed(2)) !== amount) throw new Error(ERRORS.INVALID_AMOUNT_FORMAT);

            const idempotencyKey = options?.idempotencyKey ?? randomUUID();
            if (typeof idempotencyKey !== "string" || idempotencyKey.trim().length === 0) {
                throw new Error(ERRORS.INVALID_IDEMPOTENCY_KEY);
            }

            const token = this.signPayload({ orderUuid, amount, idempotencyKey });
            const response = await this.axiosInstance.post<RefundResponse>(this.endpoints.refundOrder, { data: token });

            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * List payouts
     * @param input - Query parameters (limit, offset, order, orderBy)
     * @returns Payouts[]
     */
    async listPayouts(input: QueryParams): Promise<Payout[]> {
        const { limit, offset, order, orderBy } = input;
        if (!this.storeUuid) throw new Error(ERRORS.MISSING_STORE_UUID);
        if (limit > 150) throw new Error(ERRORS.LIMIT_OVER_MAX);

        const queryValues: QueryParams = {
            limit,
            offset,
            order,
            orderBy
        };

        const queryParams = qs.stringify(queryValues);

        const endpoint = `/stores/${this.storeUuid}/payouts?${queryParams}`;

        try {
            const response = await this.axiosInstance.get<PayoutsResponse>(endpoint, this.getAuthorizationHeader());
            return response.data.payouts;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Export the payments of a payout
     * @param payoutUuid - Payout UUID
     * @param payoutType - Export type: `excel`, `json` or `csv`
     * @returns URL to download the export
     */
    async exportPayments(payoutUuid: string, payoutType: PayoutOutputType): Promise<string> {
        if (!this.storeUuid) throw new Error(ERRORS.MISSING_STORE_UUID);

        const endpoint = `/stores/${this.storeUuid}/payouts/${encodeURIComponent(payoutUuid)}/export-${payoutType}`;
        try {
            const response = await this.axiosInstance.get<PayoutExportResponse>(endpoint, this.getAuthorizationHeader());
            return response.data.url;
        } catch (error) {
            this.handleAxiosError(error);
        }

    }

    /**
     * Get store balances
     * @returns Store balances
     */
    async getStoreBalances(): Promise<StoreBalanceResponse> {
        try {
            const response = await this.axiosInstance.get<StoreBalanceResponse>(this.endpoints.storeBalances, this.getAuthorizationHeader());
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Create a payment link
     * @param options - Payment link options
     * @returns Payment link `uuid`, `url` and `shortUrl` (`paymentUrl` is kept as a deprecated alias of `url`)
     */
    async createPaymentLink(options: PaymentLinkOptions): Promise<PaymentLinkResponse> {
        try {
            if (options.merchantReference !== undefined && options.type !== PaymentLinkType.OneTime) {
                throw new Error(ERRORS.PAYMENT_LINK_MERCHANT_REFERENCE_ONE_TIME);
            }
            if (options.showShippingOptions && (options.askAdditionalInfo !== true || !options.customerCountry)) {
                throw new Error(ERRORS.PAYMENT_LINK_SHIPPING_REQUIREMENTS);
            }

            let expiresAt = options.expiresAt;
            if (expiresAt instanceof Date) {
                if (isNaN(expiresAt.getTime())) throw new Error(ERRORS.INVALID_PAYMENT_LINK_EXPIRES_AT);
                expiresAt = expiresAt.toISOString();
            }

            const token = this.signPayload({ ...options, expiresAt });
            const response = await this.axiosInstance.post<Omit<PaymentLinkResponse, "paymentUrl">>(
                this.endpoints.paymentLinks,
                { data: token },
            );
            return { ...response.data, paymentUrl: response.data.url };
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Validate an incoming order webhook JWT token (`orderToken` in the POST body)
     * @param webhookToken - JWT token received in the webhook notification
     * @returns Decoded payment details
     */
    async validateWebhook(webhookToken: string): Promise<PaymentDetails> {
        return this.validateOrder(webhookToken);
    }

    /**
     * Validate an incoming refund webhook JWT token (`refundToken` in the POST body)
     * @param refundToken - JWT token received in the refund webhook notification
     * @returns Decoded refund details
     */
    // eslint-disable-next-line @typescript-eslint/require-await
    async validateRefundWebhook(refundToken: string): Promise<RefundWebhookPayload> {
        const decoded = this.verifyToken<RefundWebhookPayload>(refundToken, ERRORS.REFUND_TOKEN_DECODE_FAILED);
        if (decoded.accessKey !== this.accessKey) throw new Error(ERRORS.REFUND_TOKEN_DECODE_WRONG_ACCESS_KEY);
        return decoded;
    }

}
