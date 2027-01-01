import nock from "nock";

import {
    Currency,
    ERRORS,
    Locale,
    MontonioClient,
    MontonioClientOptions,
    NetworkError,
    PaymentLinkOptions,
    PaymentLinkType,
} from "../src";

import { ACCESS_KEY, decodeSignedBody, SECRET_KEY } from "./utils/helpers";

const BASE_URL = "https://sandbox-stargate.montonio.com/api";

const mockResponse = {
    uuid: "1088b447-a9ab-42aa-b473-ea6ba174c671",
    url: "https://pay.montonio.com/1088b447-a9ab-42aa-b473-ea6ba174c671",
    shortUrl: "https://pay.montonio.com/aaa-bbb-cccc",
};

describe("Payment Links", () => {
    let options: MontonioClientOptions;
    let client: MontonioClient;
    let paymentLinkOptions: PaymentLinkOptions;

    beforeEach(() => {
        options = {
            accessKey: ACCESS_KEY,
            secretKey: SECRET_KEY,
            sandbox: true,
        };
        client = new MontonioClient(options);

        paymentLinkOptions = {
            amount: 50.00,
            currency: Currency.EUR,
            description: "Invoice payment",
            locale: Locale.En,
            askAdditionalInfo: true,
            expiresAt: "2030-03-05T14:48:00.000Z",
            notificationUrl: "https://example.com/notify",
        };
    });

    afterEach(() => {
        nock.cleanAll();
    });

    it("should create a payment link and return uuid, url and shortUrl", async () => {
        nock(BASE_URL).post("/payment-links").reply(201, mockResponse);

        const result = await client.createPaymentLink(paymentLinkOptions);

        expect(result.uuid).toBe(mockResponse.uuid);
        expect(result.url).toBe(mockResponse.url);
        expect(result.shortUrl).toBe(mockResponse.shortUrl);
    });

    it("should keep paymentUrl as a deprecated alias of url", async () => {
        nock(BASE_URL).post("/payment-links").reply(201, mockResponse);

        const result = await client.createPaymentLink(paymentLinkOptions);

        expect(result.paymentUrl).toBe(mockResponse.url);
    });

    it("should sign the documented fields and the access key into the token", async () => {
        let decoded: Record<string, unknown> = {};
        nock(BASE_URL)
            .post("/payment-links", (body) => {
                decoded = decodeSignedBody(body);
                return true;
            })
            .reply(201, mockResponse);

        await client.createPaymentLink({
            ...paymentLinkOptions,
            type: PaymentLinkType.OneTime,
            merchantReference: "INVOICE-001",
            preferredProvider: "LHVBEE22",
            preferredCountry: "EE",
            paymentReference: "1010109",
            returnUrl: "https://example.com/return",
        });

        expect(decoded).toMatchObject({
            accessKey: ACCESS_KEY,
            amount: 50,
            currency: "EUR",
            description: "Invoice payment",
            locale: "en",
            askAdditionalInfo: true,
            expiresAt: "2030-03-05T14:48:00.000Z",
            type: "one_time",
            merchantReference: "INVOICE-001",
            preferredProvider: "LHVBEE22",
            preferredCountry: "EE",
            paymentReference: "1010109",
            returnUrl: "https://example.com/return",
            notificationUrl: "https://example.com/notify",
        });
        expect(decoded.exp).toEqual(expect.any(Number));
    });

    it("should convert a Date expiresAt to an ISO 8601 string", async () => {
        let decoded: Record<string, unknown> = {};
        nock(BASE_URL)
            .post("/payment-links", (body) => {
                decoded = decodeSignedBody(body);
                return true;
            })
            .reply(201, mockResponse);

        await client.createPaymentLink({ ...paymentLinkOptions, expiresAt: new Date("2030-01-02T03:04:05.000Z") });

        expect(decoded.expiresAt).toBe("2030-01-02T03:04:05.000Z");
    });

    it("should reject an invalid Date expiresAt", async () => {
        await expect(client.createPaymentLink({ ...paymentLinkOptions, expiresAt: new Date("nope") }))
            .rejects.toThrow(ERRORS.INVALID_PAYMENT_LINK_EXPIRES_AT);
    });

    it("should support shipping options", async () => {
        let decoded: Record<string, unknown> = {};
        nock(BASE_URL)
            .post("/payment-links", (body) => {
                decoded = decodeSignedBody(body);
                return true;
            })
            .reply(201, mockResponse);

        await client.createPaymentLink({ ...paymentLinkOptions, showShippingOptions: true, customerCountry: "EE" });

        expect(decoded).toMatchObject({ showShippingOptions: true, customerCountry: "EE", askAdditionalInfo: true });
    });

    it("should reject merchantReference on reusable links", async () => {
        await expect(client.createPaymentLink({ ...paymentLinkOptions, merchantReference: "X" }))
            .rejects.toThrow(ERRORS.PAYMENT_LINK_MERCHANT_REFERENCE_ONE_TIME);
        await expect(client.createPaymentLink({ ...paymentLinkOptions, type: PaymentLinkType.Reusable, merchantReference: "X" }))
            .rejects.toThrow(ERRORS.PAYMENT_LINK_MERCHANT_REFERENCE_ONE_TIME);
    });

    it("should reject showShippingOptions without askAdditionalInfo or customerCountry", async () => {
        await expect(client.createPaymentLink({ ...paymentLinkOptions, showShippingOptions: true }))
            .rejects.toThrow(ERRORS.PAYMENT_LINK_SHIPPING_REQUIREMENTS);
        await expect(client.createPaymentLink({
            ...paymentLinkOptions,
            askAdditionalInfo: false,
            showShippingOptions: true,
            customerCountry: "EE",
        })).rejects.toThrow(ERRORS.PAYMENT_LINK_SHIPPING_REQUIREMENTS);
    });

    it("should use a custom paymentLinks endpoint when configured", async () => {
        const customClient = new MontonioClient({ ...options, endpoints: { paymentLinks: "/v2/payment-links" } });
        nock(BASE_URL).post("/v2/payment-links").reply(201, mockResponse);

        await expect(customClient.createPaymentLink(paymentLinkOptions)).resolves.toMatchObject({ uuid: mockResponse.uuid });
    });

    it("should throw ApiError when the API returns an error", async () => {
        nock(BASE_URL)
            .post("/payment-links")
            .reply(400, { message: "Invalid request", code: "INVALID_REQUEST" });

        await expect(client.createPaymentLink(paymentLinkOptions)).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
    });

    it("should throw NetworkError when no response is received", async () => {
        nock(BASE_URL)
            .post("/payment-links")
            .replyWithError("Network error");

        await expect(client.createPaymentLink(paymentLinkOptions)).rejects.toBeInstanceOf(NetworkError);
    });
});
