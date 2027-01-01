import jwt from "jsonwebtoken";
import nock from "nock";

import {
    ApiError,
    Currency,
    ERRORS,
    Locale,
    MontonioClient,
    NetworkError,
    Order,
    OrderResponse,
    PaymentMethod,
    PaymentStatus,
    PayoutOutputType,
    RefundStatus,
} from "../src";

import { ACCESS_KEY, decodeSignedBody, SECRET_KEY } from "./utils/helpers";

const BASE_URL = "https://sandbox-stargate.montonio.com/api";

const baseOrder: Order = {
    merchantReference: "ORDER-1",
    returnUrl: "https://example.com/return",
    notificationUrl: "https://example.com/notify",
    grandTotal: 99.99,
    currency: Currency.EUR,
    locale: Locale.En,
    payment: {
        method: PaymentMethod.ApplePay,
        currency: Currency.EUR,
        amount: 99.99,
    },
};

const createdOrder: OrderResponse = {
    uuid: "12228dce-2f7c-4db5-8d28-5d82a19aa3b6",
    paymentStatus: PaymentStatus.PENDING,
    locale: Locale.En,
    merchantReference: "ORDER-1",
    merchantReferenceDisplay: "ORDER-1",
    merchantReturnUrl: "https://example.com/return",
    merchantNotificationUrl: "https://example.com/notify",
    grandTotal: "99.99",
    currency: Currency.EUR,
    paymentMethodType: PaymentMethod.ApplePay,
    storeUuid: "703a60eb-ed19-4fc3-8a62-4474150a962a",
    paymentIntents: [],
    refunds: [],
    availableForRefund: 0,
    isRefundableType: false,
    lineItems: [],
    billingAddress: null,
    shippingAddress: null,
    expiresAt: null,
    createdAt: "2023-02-08T13:32:55.099Z",
    storeName: "My Store Name",
    businessName: "My Business Name",
    paymentUrl: "https://stargate.montonio.com/e694c95b-0335-493d-a713-af95720f885d",
};

describe("Payments API changes", () => {
    let client: MontonioClient;

    beforeEach(() => {
        client = new MontonioClient({ accessKey: ACCESS_KEY, secretKey: SECRET_KEY, sandbox: true, storeUuid: "store-1" });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    describe("payment methods", () => {
        it("should expose applePay, googlePay and mobilePay method identifiers", () => {
            expect(PaymentMethod.ApplePay).toBe("applePay");
            expect(PaymentMethod.GooglePay).toBe("googlePay");
            expect(PaymentMethod.MobilePay).toBe("mobilePay");
        });

        it("should return wallet and MobilePay entries from getPaymentMethods", async () => {
            const wallet = { processor: "adyen", logoUrl: "https://example.com/logo.png", requiredToBeEnabled: true };
            nock(BASE_URL).get("/stores/payment-methods").reply(200, {
                id: "0bafe86b-c5cf-4c88-ba28-484a8585f0f4",
                name: "Montonio Store",
                paymentMethods: {
                    cardPayments: wallet,
                    applePay: wallet,
                    googlePay: wallet,
                    mobilePay: wallet,
                },
            });

            const result = await client.getPaymentMethods();

            expect(result.applePay?.requiredToBeEnabled).toBe(true);
            expect(result.googlePay).toEqual(wallet);
            expect(result.mobilePay).toEqual(wallet);
        });
    });

    describe("createOrder / createOrderWithDetails", () => {
        it.each([PaymentMethod.ApplePay, PaymentMethod.GooglePay, PaymentMethod.MobilePay, PaymentMethod.CardPayments])(
            "should create a %s order without methodOptions",
            async (method) => {
                let decoded: Record<string, unknown> = {};
                nock(BASE_URL)
                    .post("/orders", (body) => {
                        decoded = decodeSignedBody(body);
                        return true;
                    })
                    .reply(200, createdOrder);

                const url = await client.createOrder({ ...baseOrder, payment: { ...baseOrder.payment, method } });

                expect(url).toBe(createdOrder.paymentUrl);
                expect(decoded.payment).toEqual({ method, currency: "EUR", amount: 99.99 });
            },
        );

        it("should sign expiresIn, sessionUuid and merchantReferenceDisplay into the token", async () => {
            let decoded: Record<string, unknown> = {};
            nock(BASE_URL)
                .post("/orders", (body) => {
                    decoded = decodeSignedBody(body);
                    return true;
                })
                .reply(200, createdOrder);

            await client.createOrder({
                ...baseOrder,
                expiresIn: 60,
                sessionUuid: "087a9fb5-7a85-4e1e-b3f7-2546faab9a97",
                merchantReferenceDisplay: "Order #1",
            });

            expect(decoded).toMatchObject({
                accessKey: ACCESS_KEY,
                expiresIn: 60,
                sessionUuid: "087a9fb5-7a85-4e1e-b3f7-2546faab9a97",
                merchantReferenceDisplay: "Order #1",
            });
        });

        it.each([4, 44641, 10.5])("should reject expiresIn = %p", async (expiresIn) => {
            await expect(client.createOrder({ ...baseOrder, expiresIn })).rejects.toThrow(ERRORS.INVALID_EXPIRES_IN);
        });

        it.each([5, 44640])("should accept expiresIn = %p", async (expiresIn) => {
            nock(BASE_URL).post("/orders").reply(200, createdOrder);

            await expect(client.createOrder({ ...baseOrder, expiresIn })).resolves.toBe(createdOrder.paymentUrl);
        });

        it("should return the full created order from createOrderWithDetails", async () => {
            nock(BASE_URL).post("/orders").reply(200, createdOrder);

            const result = await client.createOrderWithDetails(baseOrder);

            expect(result).toEqual(createdOrder);
            expect(result.uuid).toBe(createdOrder.uuid);
        });

        it("should run the same validation in createOrderWithDetails", async () => {
            await expect(client.createOrderWithDetails({
                ...baseOrder,
                payment: { ...baseOrder.payment, method: PaymentMethod.Blik },
            })).rejects.toThrow(ERRORS.INVALID_CURRENCY);
        });

        it("should throw ApiError from createOrderWithDetails on API failure", async () => {
            nock(BASE_URL).post("/orders").reply(400, { message: "grandTotal must be a number" });

            await expect(client.createOrderWithDetails(baseOrder)).rejects.toBeInstanceOf(ApiError);
        });
    });

    describe("createSession", () => {
        it("should POST a signed token with the access key and return the session uuid", async () => {
            let decoded: Record<string, unknown> = {};
            nock(BASE_URL)
                .post("/sessions", (body) => {
                    decoded = decodeSignedBody(body);
                    return true;
                })
                .reply(201, { uuid: "087a9fb5-7a85-4e1e-b3f7-2546faab9a97" });

            const result = await client.createSession();

            expect(result).toEqual({ uuid: "087a9fb5-7a85-4e1e-b3f7-2546faab9a97" });
            expect(decoded.accessKey).toBe(ACCESS_KEY);
            expect(decoded.exp).toEqual(expect.any(Number));
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).post("/sessions").reply(401, { message: "STORE_NOT_FOUND" });

            await expect(client.createSession()).rejects.toMatchObject({ status: 401 });
        });

        it("should throw NetworkError when no response is received", async () => {
            nock(BASE_URL).post("/sessions").replyWithError("ECONNRESET");

            await expect(client.createSession()).rejects.toBeInstanceOf(NetworkError);
        });
    });

    describe("createRefund idempotency", () => {
        const refundResponse = {
            uuid: "97b20084-319a-4cce-92f5-56d3b41a986a",
            amount: 25,
            status: RefundStatus.PENDING,
            currency: Currency.EUR,
            createdAt: "2023-05-23T08:37:55.534Z",
            type: "PARTIAL_REFUND",
        };

        it("should send the caller-provided idempotency key", async () => {
            let decoded: Record<string, unknown> = {};
            nock(BASE_URL)
                .post("/refunds", (body) => {
                    decoded = decodeSignedBody(body);
                    return true;
                })
                .reply(200, refundResponse);

            await client.createRefund("order-uuid", 25, { idempotencyKey: "my-key-1" });

            expect(decoded).toMatchObject({ accessKey: ACCESS_KEY, orderUuid: "order-uuid", amount: 25, idempotencyKey: "my-key-1" });
        });

        it("should generate a new UUID v4 key per call when none is provided", async () => {
            const keys: unknown[] = [];
            nock(BASE_URL)
                .post("/refunds", (body) => {
                    keys.push(decodeSignedBody(body).idempotencyKey);
                    return true;
                })
                .times(2)
                .reply(200, refundResponse);

            await client.createRefund("order-uuid", 25);
            await client.createRefund("order-uuid", 25);

            expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
            expect(keys[0]).not.toBe(keys[1]);
        });

        it("should reject an empty idempotency key", async () => {
            await expect(client.createRefund("order-uuid", 25, { idempotencyKey: " " })).rejects.toThrow(ERRORS.INVALID_IDEMPOTENCY_KEY);
        });

        it("should surface the duplicate idempotency key error from the API", async () => {
            nock(BASE_URL).post("/refunds").reply(400, { message: "Order uuid [x] already has a refund with same idempotency key" });

            await expect(client.createRefund("order-uuid", 25, { idempotencyKey: "dup" }))
                .rejects.toThrow("already has a refund with same idempotency key");
        });
    });

    describe("validateRefundWebhook", () => {
        const refundPayload = {
            refundUuid: "a721af46-2dcb-4223-a227-5f85d1606cfe",
            refundStatus: "SUCCESSFUL",
            refundStatusDescription: null,
            accessKey: ACCESS_KEY,
            refundAmount: 33.09,
            orderUuid: "4a9115b7-8e55-48f4-bd7e-febc2402e8a0",
        };

        it("should verify and decode a refund token", async () => {
            const token = jwt.sign(refundPayload, SECRET_KEY, { expiresIn: "7d" });

            const result = await client.validateRefundWebhook(token);

            expect(result).toMatchObject(refundPayload);
            expect(result.refundStatus).toBe(RefundStatus.SUCCESSFUL);
        });

        it("should reject a token signed with another secret", async () => {
            const token = jwt.sign(refundPayload, "otherSecret");

            await expect(client.validateRefundWebhook(token)).rejects.toThrow(ERRORS.REFUND_TOKEN_DECODE_FAILED);
        });

        it("should reject a token with a different access key", async () => {
            const token = jwt.sign({ ...refundPayload, accessKey: "other" }, SECRET_KEY);

            await expect(client.validateRefundWebhook(token)).rejects.toThrow(ERRORS.REFUND_TOKEN_DECODE_WRONG_ACCESS_KEY);
        });

        it("should reject a malformed or empty token", async () => {
            await expect(client.validateRefundWebhook("garbage")).rejects.toThrow(ERRORS.REFUND_TOKEN_DECODE_FAILED);
            await expect(client.validateRefundWebhook("")).rejects.toThrow(ERRORS.REFUND_TOKEN_DECODE_FAILED);
        });
    });

    describe("order token with paymentLinkUuid", () => {
        it("should return paymentLinkUuid for payment-link orders", async () => {
            const token = jwt.sign({
                uuid: "order-uuid",
                accessKey: ACCESS_KEY,
                paymentStatus: PaymentStatus.PAID,
                paymentLinkUuid: "payment-link-uuid",
            }, SECRET_KEY);

            const result = await client.validateOrder(token);

            expect(result.paymentLinkUuid).toBe("payment-link-uuid");
        });
    });

    describe("exportPayments", () => {
        it.each([PayoutOutputType.EXCEL, PayoutOutputType.JSON, PayoutOutputType.CSV])("should export %s", async (type) => {
            nock(BASE_URL)
                .get(`/stores/store-1/payouts/payout-1/export-${type}`)
                .reply(200, { url: `https://example.com/export.${type}` });

            await expect(client.exportPayments("payout-1", type)).resolves.toBe(`https://example.com/export.${type}`);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).get("/stores/store-1/payouts/payout-1/export-csv").reply(404, { message: "Payout not found" });

            await expect(client.exportPayments("payout-1", PayoutOutputType.CSV)).rejects.toMatchObject({ status: 404 });
        });
    });

    describe("endpoint overrides", () => {
        it("should merge partial endpoint overrides with the defaults", async () => {
            const customClient = new MontonioClient({
                accessKey: ACCESS_KEY,
                secretKey: SECRET_KEY,
                endpoints: { createOrder: "/custom-orders" },
            });
            nock(BASE_URL).post("/custom-orders").reply(200, createdOrder);
            nock(BASE_URL).get("/store-balances").reply(200, { store: {}, balances: {} });

            await expect(customClient.createOrder(baseOrder)).resolves.toBe(createdOrder.paymentUrl);
            await expect(customClient.getStoreBalances()).resolves.toEqual({ store: {}, balances: {} });
        });
    });
});
