import jwt from "jsonwebtoken";
import nock from "nock";

import {
    AdditionalServiceCode,
    ApiError,
    CreateShipmentRequest,
    ERRORS,
    LabelOrderBy,
    LabelPageSize,
    LockerSize,
    MontonioShippingClient,
    MontonioShippingClientOptions,
    NetworkError,
    PickupPointSubtype,
    ShipmentResponse,
    ShippingMethodType,
    ShippingWebhookEventType,
} from "../src";

import { ACCESS_KEY, decodeBearer, SECRET_KEY } from "./utils/helpers";

const BASE_URL = "https://sandbox-shipping.montonio.com/api/v2";

const shipmentResponse: ShipmentResponse = {
    id: "4c1f8213-eec0-4ee6-8661-613eca9dd27e",
    createdAt: "2024-06-14T13:03:49.039Z",
    status: "registered",
    montonioOrderUuid: null,
    merchantReference: "order 1",
    sender: null,
    receiver: {
        id: "e75cf0f8-9417-456b-927b-1ac95bbbab49",
        firstName: null,
        lastName: null,
        name: "Receiver X",
        companyName: null,
        streetAddress: "Kai 11",
        locality: "Tallinn",
        region: null,
        postalCode: "10111",
        country: "EE",
        phoneCountryCode: "372",
        phoneNumber: "53334770",
        email: "support@montonio.com",
    },
    parcels: [
        {
            id: "00b000c6-d694-4bb0-b1db-6159c45ffed2",
            weight: 1,
            length: null,
            height: null,
            width: null,
            carrierParcelId: "CC543130987EE",
            trackingLink: "https://minu.omniva.ee/track/CC543130987EE?language=et",
            dropOffPin: null,
        },
    ],
    shippingMethod: {
        id: "98b391d7-5299-447c-9ad7-6b4042ef8b2f",
        type: ShippingMethodType.PickupPoint,
        carrierCode: "omniva",
        countryCode: "EE",
    },
    carrierShipmentId: null,
    store: { id: "5d165f67-184f-451a-b819-214aabe25c00" },
    products: null,
};

const labelFilePending = {
    id: "44cb7cbf-8ac9-48b8-ba9c-2162f8420885",
    status: "pending",
    pageSize: "A4",
    labelsPerPage: "1",
    orderLabelsBy: "carrier",
    labelFileUrl: null,
};

const labelFileReady = {
    ...labelFilePending,
    status: "ready",
    labelFileUrl: "https://labels.example.com/label.pdf",
};

describe("MontonioShippingClient", () => {
    let options: MontonioShippingClientOptions;
    let client: MontonioShippingClient;

    beforeEach(() => {
        options = {
            accessKey: ACCESS_KEY,
            secretKey: SECRET_KEY,
            sandbox: true,
        };
        client = new MontonioShippingClient(options);
    });

    afterEach(() => {
        nock.cleanAll();
    });

    describe("constructor", () => {
        it("should initialize with the v2 sandbox URL when sandbox is true", () => {
            expect(client).toHaveProperty("baseUrl", BASE_URL);
        });

        it("should default to sandbox when sandbox is omitted", () => {
            const defaultClient = new MontonioShippingClient({ accessKey: ACCESS_KEY, secretKey: SECRET_KEY });
            expect(defaultClient).toHaveProperty("baseUrl", BASE_URL);
        });

        it("should initialize with the v2 production URL when sandbox is false", () => {
            const prodClient = new MontonioShippingClient({ ...options, sandbox: false });
            expect(prodClient).toHaveProperty("baseUrl", "https://shipping.montonio.com/api/v2");
        });

        it("should use a custom URL when provided", () => {
            const customClient = new MontonioShippingClient({ ...options, url: "http://localhost:1234/api/v2" });
            expect(customClient).toHaveProperty("baseUrl", "http://localhost:1234/api/v2");
        });

        it("should throw error when required options are missing", () => {
            expect(() => new MontonioShippingClient({ accessKey: "", secretKey: "", sandbox: true }))
                .toThrow(ERRORS.MISSING_OPTIONS);
        });
    });

    describe("authentication", () => {
        it("should send a Bearer JWT signed with the secret key containing the access key", async () => {
            let authHeader: string | string[] | undefined;
            nock(BASE_URL)
                .get("/carriers")
                .reply(function () {
                    authHeader = this.req.headers.authorization;
                    return [200, { carriers: [] }];
                });

            await client.getCarriers();

            expect(decodeBearer(authHeader)).toMatchObject({ accessKey: ACCESS_KEY });
        });
    });

    describe("getCarriers", () => {
        it("should return a list of carriers", async () => {
            const mockCarriers = {
                carriers: [
                    {
                        id: "aa8c5e19-ab56-425a-b8b8-7564b690a080",
                        code: "smartpost",
                        name: "SmartPosti",
                        logoUrl: "https://public.montonio.com/images/carrier_logos/smartpost.svg",
                        contracts: null,
                        hasMontonioContract: true,
                        supportedContractTypes: ["DIRECT", "MONTONIO"],
                    },
                ],
            };

            nock(BASE_URL).get("/carriers").reply(200, mockCarriers);

            const result = await client.getCarriers();

            expect(result).toHaveLength(1);
            expect(result[0].id).toBe("aa8c5e19-ab56-425a-b8b8-7564b690a080");
            expect(result[0].hasMontonioContract).toBe(true);
            expect(result[0].contracts).toBeNull();
        });

        it("should throw ApiError with status on API failure", async () => {
            nock(BASE_URL).get("/carriers").reply(401, { message: "Unauthorized", code: "UNAUTHORIZED" });

            const promise = client.getCarriers();
            await expect(promise).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
            await expect(promise).rejects.toBeInstanceOf(ApiError);
            await expect(promise).rejects.toMatchObject({ status: 401 });
        });

        it("should join array validation messages in the error", async () => {
            nock(BASE_URL).get("/carriers").reply(400, { message: ["a is required", "b is invalid"] });

            await expect(client.getCarriers()).rejects.toThrow("a is required, b is invalid");
        });

        it("should throw NetworkError when no response is received", async () => {
            nock(BASE_URL).get("/carriers").replyWithError("socket hang up");

            await expect(client.getCarriers()).rejects.toBeInstanceOf(NetworkError);
        });
    });

    describe("getShippingMethods", () => {
        it("should return shipping methods grouped by country", async () => {
            const mockMethods = {
                countries: [
                    {
                        countryCode: "EE",
                        carriers: [
                            {
                                carrierCode: "omniva",
                                shippingMethods: [
                                    {
                                        type: "pickupPoint",
                                        subtypes: [{ code: "parcelMachine" }, { code: "postOffice" }],
                                        constraints: { parcelDimensionsRequired: false },
                                    },
                                ],
                            },
                        ],
                    },
                ],
            };

            nock(BASE_URL).get("/shipping-methods").reply(200, mockMethods);

            const result = await client.getShippingMethods();

            expect(result).toHaveLength(1);
            expect(result[0].countryCode).toBe("EE");
            const method = result[0].carriers[0].shippingMethods[0];
            expect(method.type).toBe(ShippingMethodType.PickupPoint);
            expect(method.subtypes?.map((s) => s.code)).toEqual([PickupPointSubtype.ParcelMachine, PickupPointSubtype.PostOffice]);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).get("/shipping-methods").reply(500, { message: "Internal error" });

            await expect(client.getShippingMethods()).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
        });
    });

    describe("getPickupPoints", () => {
        it("should call /shipping-methods/pickup-points and return pickup points", async () => {
            const mockPickupPoints = {
                pickupPoints: [
                    {
                        id: "98b391d7-5299-447c-9ad7-6b4042ef8b2f",
                        name: "Laagri Coop Maksimarketi pakiautomaat",
                        type: "parcelMachine",
                        streetAddress: "Pärnu mnt 558a",
                        locality: "Laagri alevik",
                        postalCode: "96067",
                        carrierCode: "omniva",
                        additionalServices: [{ code: "cod" }, { code: "ageVerification" }],
                    },
                ],
                countryCode: "EE",
            };

            nock(BASE_URL)
                .get("/shipping-methods/pickup-points")
                .query({ carrierCode: "omniva", countryCode: "EE" })
                .reply(200, mockPickupPoints);

            const result = await client.getPickupPoints("omniva", "EE");

            expect(result).toHaveLength(1);
            expect(result[0].id).toBe("98b391d7-5299-447c-9ad7-6b4042ef8b2f");
            expect(result[0].type).toBe(PickupPointSubtype.ParcelMachine);
            expect(result[0].additionalServices).toEqual([{ code: "cod" }, { code: "ageVerification" }]);
        });

        it("should filter by camelCase subtype when provided", async () => {
            nock(BASE_URL)
                .get("/shipping-methods/pickup-points")
                .query({ carrierCode: "dpd", countryCode: "LV", type: "parcelShop" })
                .reply(200, { pickupPoints: [], countryCode: "LV" });

            const result = await client.getPickupPoints("dpd", "LV", PickupPointSubtype.ParcelShop);

            expect(result).toHaveLength(0);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL)
                .get("/shipping-methods/pickup-points")
                .query(true)
                .reply(400, { message: "countryCode must be a valid ISO 3166-2 code" });

            await expect(client.getPickupPoints("omniva", "XX")).rejects.toThrow("countryCode must be a valid ISO 3166-2 code");
        });
    });

    describe("getCourierServices", () => {
        it("should return courier services for a carrier and country", async () => {
            const mockResponse = {
                courierServices: [
                    {
                        id: "0ffb9b04-3927-462a-a393-4f1e21f2ee55",
                        name: "Standard",
                        type: "standard",
                        carrierCode: "omniva",
                        additionalServices: [{ code: "cod" }],
                    },
                ],
                countryCode: "EE",
            };

            nock(BASE_URL)
                .get("/shipping-methods/courier-services")
                .query({ carrierCode: "omniva", countryCode: "EE" })
                .reply(200, mockResponse);

            const result = await client.getCourierServices("omniva", "EE");

            expect(result).toEqual(mockResponse.courierServices);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL)
                .get("/shipping-methods/courier-services")
                .query(true)
                .reply(404, { message: "Carrier not found" });

            await expect(client.getCourierServices("nope", "EE")).rejects.toMatchObject({ status: 404 });
        });
    });

    describe("filterShippingMethodsByParcels", () => {
        const parcels = [{ weight: 2, length: 0.61, height: 0.36, width: 0.43 }];

        it("should POST parcels with destination and source query params", async () => {
            const mockResponse = {
                countries: [
                    {
                        countryCode: "EE",
                        carriers: [
                            {
                                carrierCode: "dpd",
                                shippingMethods: [{ type: "courier", constraints: { parcelDimensionsRequired: false } }],
                            },
                        ],
                    },
                ],
            };

            let receivedBody: unknown;
            nock(BASE_URL)
                .post("/shipping-methods/filter-by-parcels", (body) => {
                    receivedBody = body;
                    return true;
                })
                .query({ destination: "EE", source: "LV" })
                .reply(200, mockResponse);

            const result = await client.filterShippingMethodsByParcels({ destination: "EE", source: "LV", parcels });

            expect(receivedBody).toEqual({ parcels });
            expect(result[0].carriers[0].carrierCode).toBe("dpd");
        });

        it("should omit source when not provided", async () => {
            nock(BASE_URL)
                .post("/shipping-methods/filter-by-parcels")
                .query({ destination: "EE" })
                .reply(200, { countries: [] });

            await expect(client.filterShippingMethodsByParcels({ destination: "EE", parcels })).resolves.toEqual([]);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL)
                .post("/shipping-methods/filter-by-parcels")
                .query(true)
                .reply(400, { message: "parcels must not be empty" });

            await expect(client.filterShippingMethodsByParcels({ destination: "EE", parcels: [] }))
                .rejects.toThrow(ERRORS.API_REQUEST_FAILED);
        });
    });

    describe("getShippingRates", () => {
        const request = {
            destination: "EE",
            parcels: [{ items: [{ length: 20, width: 15, height: 10, dimensionUnit: "cm" as const, weight: 0.5, weightUnit: "kg" as const, quantity: 1 }] }],
        };

        const mockResponse = {
            calculationDetails: {
                estimatedParcels: [
                    {
                        length: 20,
                        width: 15,
                        height: 10,
                        dimensionUnit: "cm",
                        actualWeight: 0.5,
                        volumetricWeight: 0.75,
                        chargeableWeight: 0.75,
                        weightUnit: "kg",
                        bufferApplied: 0,
                    },
                ],
            },
            destination: "EE",
            carriers: [
                {
                    carrierCode: "omniva",
                    shippingMethods: [
                        { type: "pickupPoint", subtypes: [{ code: "parcelMachine", rate: "2.50", currency: "EUR" }] },
                    ],
                },
            ],
        };

        it("should POST the request with filter query params", async () => {
            let receivedBody: unknown;
            nock(BASE_URL)
                .post("/shipping-methods/rates", (body) => {
                    receivedBody = body;
                    return true;
                })
                .query({ carrierCode: "omniva", shippingMethodType: "pickupPoint" })
                .reply(200, mockResponse);

            const result = await client.getShippingRates(request, {
                carrierCode: "omniva",
                shippingMethodType: ShippingMethodType.PickupPoint,
            });

            expect(receivedBody).toEqual(request);
            expect(result.carriers[0].shippingMethods[0].subtypes[0].rate).toBe("2.50");
        });

        it("should work without filters", async () => {
            nock(BASE_URL).post("/shipping-methods/rates").reply(200, mockResponse);

            const result = await client.getShippingRates(request);

            expect(result.destination).toBe("EE");
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).post("/shipping-methods/rates").reply(400, { message: "destination is required" });

            await expect(client.getShippingRates(request)).rejects.toThrow("destination is required");
        });
    });

    describe("createShipment", () => {
        const shipmentData: CreateShipmentRequest = {
            merchantReference: "order 1",
            montonioOrderUuid: "240b8d02-1b59-4685-87e6-c37ff4a2bacc",
            orderComment: "Leave at the door",
            synchronous: true,
            shippingMethod: {
                type: ShippingMethodType.PickupPoint,
                id: "98b391d7-5299-447c-9ad7-6b4042ef8b2f",
                lockerSize: LockerSize.M,
                additionalServices: [{ code: AdditionalServiceCode.Cod, params: { amount: 25.5 } }],
            },
            sender: {
                name: "Sender Y",
                streetAddress: "Kai 1",
                locality: "Tallinn",
                postalCode: "10111",
                country: "EE",
                phoneCountryCode: "372",
                phoneNumber: "53334770",
            },
            receiver: {
                name: "Receiver X",
                email: "support@montonio.com",
                phoneCountryCode: "372",
                phoneNumber: "53334770",
            },
            parcels: [{ weight: 1 }],
            products: [{ sku: "product-123", name: "Blue Police Car", quantity: 3, price: 19.99, currency: "EUR" }],
        };

        it("should create a shipment and return the v2 shipment", async () => {
            let receivedBody: unknown;
            nock(BASE_URL)
                .post("/shipments", (body) => {
                    receivedBody = body;
                    return true;
                })
                .reply(201, shipmentResponse);

            const result = await client.createShipment(shipmentData);

            expect(receivedBody).toEqual(shipmentData);
            expect(result.id).toBe(shipmentResponse.id);
            expect(result.parcels[0].carrierParcelId).toBe("CC543130987EE");
            expect(result.parcels[0].trackingLink).toContain("omniva.ee");
        });

        it("should map deprecated pickupPointId to shippingMethod.id and not send it", async () => {
            let receivedBody: Record<string, unknown> = {};
            nock(BASE_URL)
                .post("/shipments", (body: Record<string, unknown>) => {
                    receivedBody = body;
                    return true;
                })
                .reply(201, shipmentResponse);

            await client.createShipment({
                shippingMethod: { type: ShippingMethodType.PickupPoint, id: "old-method-uuid" },
                receiver: { name: "Jane", phoneCountryCode: "372", phoneNumber: "55512345" },
                parcels: [{ weight: 1.5 }],
                pickupPointId: "PP-001",
            });

            expect(receivedBody).not.toHaveProperty("pickupPointId");
            expect(receivedBody.shippingMethod).toEqual({ type: "pickupPoint", id: "PP-001" });
        });

        it("should drop pickupPointId without touching shippingMethod for courier shipments", async () => {
            let receivedBody: Record<string, unknown> = {};
            nock(BASE_URL)
                .post("/shipments", (body: Record<string, unknown>) => {
                    receivedBody = body;
                    return true;
                })
                .reply(201, shipmentResponse);

            await client.createShipment({
                shippingMethod: { type: ShippingMethodType.Courier, id: "courier-service-id" },
                receiver: { name: "Jane", phoneCountryCode: "372", phoneNumber: "55512345" },
                parcels: [{ weight: 1.5 }],
                pickupPointId: "PP-001",
            });

            expect(receivedBody).not.toHaveProperty("pickupPointId");
            expect(receivedBody.shippingMethod).toEqual({ type: "courier", id: "courier-service-id" });
        });

        it("should keep the deprecated CourierDelivery alias equal to courier", () => {
            expect(ShippingMethodType.CourierDelivery).toBe("courier");
        });

        it("should throw ApiError with status 409 when the shipment already exists", async () => {
            nock(BASE_URL)
                .post("/shipments")
                .reply(409, { message: "Shipment already exists" });

            await expect(client.createShipment(shipmentData)).rejects.toMatchObject({ status: 409 });
        });
    });

    describe("updateShipment", () => {
        it("should PATCH the shipment and return the updated shipment", async () => {
            let receivedBody: unknown;
            nock(BASE_URL)
                .patch(`/shipments/${shipmentResponse.id}`, (body) => {
                    receivedBody = body;
                    return true;
                })
                .reply(200, shipmentResponse);

            const update = { receiver: { phoneCountryCode: "372", phoneNumber: "53334770" } };
            const result = await client.updateShipment(shipmentResponse.id, update);

            expect(receivedBody).toEqual(update);
            expect(result.status).toBe("registered");
        });

        it("should throw when the shipment ID is empty", async () => {
            await expect(client.updateShipment("", {})).rejects.toThrow(ERRORS.MISSING_ID);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL)
                .patch("/shipments/abc")
                .reply(500, { message: "There was a problem while updating the shipment" });

            await expect(client.updateShipment("abc", {})).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
        });
    });

    describe("getShipment", () => {
        it("should return shipment details by ID", async () => {
            nock(BASE_URL).get(`/shipments/${shipmentResponse.id}`).reply(200, shipmentResponse);

            const result = await client.getShipment(shipmentResponse.id);

            expect(result).toEqual(shipmentResponse);
        });

        it("should URL-encode the shipment ID", async () => {
            nock(BASE_URL).get("/shipments/a%2Fb").reply(200, shipmentResponse);

            await expect(client.getShipment("a/b")).resolves.toEqual(shipmentResponse);
        });

        it("should throw ApiError when the shipment is not found", async () => {
            nock(BASE_URL).get("/shipments/missing").reply(404, { message: "Shipment not found" });

            await expect(client.getShipment("missing")).rejects.toMatchObject({ status: 404 });
        });
    });

    describe("createLabelFile", () => {
        it("should POST the label file request", async () => {
            let receivedBody: unknown;
            nock(BASE_URL)
                .post("/label-files", (body) => {
                    receivedBody = body;
                    return true;
                })
                .reply(201, labelFilePending);

            const request = {
                shipmentIds: [shipmentResponse.id],
                pageSize: LabelPageSize.A4,
                labelsPerPage: 1 as const,
                orderLabelsBy: LabelOrderBy.Carrier,
            };
            const result = await client.createLabelFile(request);

            expect(receivedBody).toEqual(request);
            expect(result.status).toBe("pending");
            expect(result.labelFileUrl).toBeNull();
        });

        it("should reject an empty list of shipment IDs", async () => {
            await expect(client.createLabelFile({ shipmentIds: [] })).rejects.toThrow(ERRORS.MISSING_SHIPMENT_IDS);
        });

        it("should reject more than 100 shipment IDs", async () => {
            const shipmentIds = Array.from({ length: 101 }, (_, i) => `id-${i}`);
            await expect(client.createLabelFile({ shipmentIds })).rejects.toThrow(ERRORS.TOO_MANY_SHIPMENT_IDS);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).post("/label-files").reply(400, { message: "Shipment is not registered" });

            await expect(client.createLabelFile({ shipmentIds: ["x"] })).rejects.toThrow("Shipment is not registered");
        });
    });

    describe("getLabelFile", () => {
        it("should return the label file", async () => {
            nock(BASE_URL).get(`/label-files/${labelFileReady.id}`).reply(200, labelFileReady);

            const result = await client.getLabelFile(labelFileReady.id);

            expect(result.labelFileUrl).toBe(labelFileReady.labelFileUrl);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).get("/label-files/missing").reply(500, { message: "There was a problem getting the label file" });

            await expect(client.getLabelFile("missing")).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
        });
    });

    describe("getShipmentLabel (deprecated)", () => {
        it("should create a synchronous label file for the shipment and return its URL", async () => {
            let receivedBody: unknown;
            nock(BASE_URL)
                .post("/label-files", (body) => {
                    receivedBody = body;
                    return true;
                })
                .reply(201, labelFileReady);

            const result = await client.getShipmentLabel(shipmentResponse.id);

            expect(receivedBody).toEqual({ shipmentIds: [shipmentResponse.id], synchronous: true });
            expect(result).toBe(labelFileReady.labelFileUrl);
        });

        it("should throw a clear error when the label file is not ready", async () => {
            nock(BASE_URL).post("/label-files").reply(201, labelFilePending);

            await expect(client.getShipmentLabel(shipmentResponse.id)).rejects.toThrow(ERRORS.LABEL_FILE_NOT_READY);
        });

        it("should throw ApiError on API failure", async () => {
            nock(BASE_URL).post("/label-files").reply(404, { message: "Shipment not found" });

            await expect(client.getShipmentLabel("not-found")).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
        });
    });

    describe("webhooks", () => {
        const webhook = {
            id: "92965086-24a3-4fbd-919a-661142210c48",
            createdAt: "2024-05-31T14:02:47.780Z",
            url: "https://example.com/shipping-events",
            enabledEvents: ["shipment.registered", "labelFile.ready"],
        };

        it("createWebhook should POST url and enabledEvents", async () => {
            let receivedBody: unknown;
            nock(BASE_URL)
                .post("/webhooks", (body) => {
                    receivedBody = body;
                    return true;
                })
                .reply(201, webhook);

            const request = {
                url: webhook.url,
                enabledEvents: [ShippingWebhookEventType.ShipmentRegistered, ShippingWebhookEventType.LabelFileReady],
            };
            const result = await client.createWebhook(request);

            expect(receivedBody).toEqual(request);
            expect(result).toEqual(webhook);
        });

        it("createWebhook should throw ApiError when the webhook limit is reached", async () => {
            nock(BASE_URL).post("/webhooks").reply(403, { message: "Webhook limit has been reached" });

            await expect(client.createWebhook({ url: webhook.url, enabledEvents: [] })).rejects.toMatchObject({ status: 403 });
        });

        it("listWebhooks should unwrap the data array", async () => {
            nock(BASE_URL).get("/webhooks").reply(200, { data: [webhook] });

            await expect(client.listWebhooks()).resolves.toEqual([webhook]);
        });

        it("listWebhooks should throw ApiError on API failure", async () => {
            nock(BASE_URL).get("/webhooks").reply(500, { message: "There was a problem fetching the webhooks" });

            await expect(client.listWebhooks()).rejects.toThrow(ERRORS.API_REQUEST_FAILED);
        });

        it("deleteWebhook should DELETE the webhook", async () => {
            const scope = nock(BASE_URL).delete(`/webhooks/${webhook.id}`).reply(200, {});

            await expect(client.deleteWebhook(webhook.id)).resolves.toBeUndefined();
            expect(scope.isDone()).toBe(true);
        });

        it("deleteWebhook should throw when the ID is empty", async () => {
            await expect(client.deleteWebhook("")).rejects.toThrow(ERRORS.MISSING_ID);
        });

        it("deleteWebhook should throw ApiError on API failure", async () => {
            nock(BASE_URL).delete("/webhooks/bad").reply(400, { message: "Bad request" });

            await expect(client.deleteWebhook("bad")).rejects.toMatchObject({ status: 400 });
        });
    });

    describe("validateShippingWebhook", () => {
        const event = {
            eventId: "e1be81fb-2355-44b2-9f28-2b1a691151bb",
            shipmentId: shipmentResponse.id,
            created: "2024-06-13T10:51:57.322Z",
            data: shipmentResponse,
            eventType: "shipment.registered",
        };

        it("should verify the payload JWT from the body and return the decoded event", async () => {
            const payload = jwt.sign(event, SECRET_KEY, { algorithm: "HS256", expiresIn: "7d" });

            const result = await client.validateShippingWebhook({ payload });

            expect(result).toMatchObject(event);
            expect(result.eventType).toBe(ShippingWebhookEventType.ShipmentRegistered);
            if (result.eventType === ShippingWebhookEventType.ShipmentRegistered) {
                expect(result.data.parcels[0].carrierParcelId).toBe("CC543130987EE");
            }
        });

        it("should accept the raw payload token string", async () => {
            const labelEvent = {
                eventId: "x",
                labelFileId: labelFileReady.id,
                created: "2024-06-13T10:51:57.322Z",
                data: labelFileReady,
                eventType: "labelFile.ready",
            };
            const payload = jwt.sign(labelEvent, SECRET_KEY);

            const result = await client.validateShippingWebhook(payload);

            expect(result).toMatchObject(labelEvent);
        });

        it("should reject a token signed with another secret", async () => {
            const payload = jwt.sign(event, "wrongSecret");

            await expect(client.validateShippingWebhook({ payload })).rejects.toThrow(ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        });

        it("should reject an expired token", async () => {
            const payload = jwt.sign({ ...event, exp: Math.floor(Date.now() / 1000) - 10 }, SECRET_KEY);

            await expect(client.validateShippingWebhook({ payload })).rejects.toThrow(ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        });

        it("should reject a token signed with a non-HS256 algorithm", async () => {
            const payload = jwt.sign(event, SECRET_KEY, { algorithm: "HS512" });

            await expect(client.validateShippingWebhook({ payload })).rejects.toThrow(ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        });

        it("should reject a token without an eventType", async () => {
            const payload = jwt.sign({ foo: "bar" }, SECRET_KEY);

            await expect(client.validateShippingWebhook({ payload })).rejects.toThrow(ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        });

        it("should reject a body without a payload", async () => {
            await expect(client.validateShippingWebhook({} as { payload: string })).rejects.toThrow(ERRORS.SHIPPING_WEBHOOK_MISSING_PAYLOAD);
        });

        it("should reject a malformed token", async () => {
            await expect(client.validateShippingWebhook({ payload: "not-a-jwt" })).rejects.toThrow(ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        });
    });
});
