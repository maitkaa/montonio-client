import { MontonioBaseClient } from "../base";
import { LabelFileStatus, PickupPointSubtype, ShippingMethodType } from "../enums";
import { ERRORS } from "../errors";
import {
    Carrier,
    CarriersResponse,
    CountryShippingMethods,
    CourierService,
    CourierServicesResponse,
    CreateLabelFileRequest,
    CreateShipmentRequest,
    CreateShippingWebhookRequest,
    FilterShippingMethodsByParcelsRequest,
    LabelFile,
    PickupPoint,
    PickupPointsResponse,
    ShipmentResponse,
    ShippingMethodsResponse,
    ShippingRatesFilter,
    ShippingRatesRequest,
    ShippingRatesResponse,
    ShippingWebhook,
    ShippingWebhookBody,
    ShippingWebhookEvent,
    ShippingWebhooksResponse,
    UpdateShipmentRequest,
} from "../types";

export interface MontonioShippingClientOptions {
    accessKey: string;
    secretKey: string;
    sandbox?: boolean;
    /** Overrides the base URL. Must include the API version, e.g. `https://shipping.montonio.com/api/v2`. */
    url?: string;
}

/**
 * Montonio Shipping API v2 client
 */
export class MontonioShippingClient extends MontonioBaseClient {

    constructor(options: MontonioShippingClientOptions) {
        if (!options || !options.accessKey || !options.secretKey) {
            throw new Error(ERRORS.MISSING_OPTIONS);
        }

        const { accessKey, secretKey, sandbox, url } = options;

        const baseUrl = url ?? (sandbox !== false
            ? "https://sandbox-shipping.montonio.com/api/v2"
            : "https://shipping.montonio.com/api/v2");

        super(accessKey, secretKey, baseUrl);
    }

    private static requireId(id: string): string {
        if (typeof id !== "string" || id.length === 0) throw new Error(ERRORS.MISSING_ID);
        return encodeURIComponent(id);
    }

    // -----------------------------------------------------------------------
    // Carriers and shipping methods
    // -----------------------------------------------------------------------

    /**
     * Get all carriers, their contracts and whether they support Montonio contracts
     * @returns List of carriers
     */
    async getCarriers(): Promise<Carrier[]> {
        try {
            const response = await this.axiosInstance.get<CarriersResponse>("/carriers", this.getAuthorizationHeader());
            return response.data.carriers;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get the store's shipping methods, grouped by country and carrier
     * @returns Shipping methods per country
     */
    async getShippingMethods(): Promise<CountryShippingMethods[]> {
        try {
            const response = await this.axiosInstance.get<ShippingMethodsResponse>("/shipping-methods", this.getAuthorizationHeader());
            return response.data.countries;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get pickup points (parcel machines, parcel shops, post offices)
     * @param carrierCode - Carrier code (e.g. "omniva", "dpd")
     * @param countryCode - Receiver country code (e.g. "EE", "LV")
     * @param type - Optional pickup point subtype filter
     * @returns List of pickup points. Use a pickup point's `id` as `shippingMethod.id` when creating a shipment.
     */
    async getPickupPoints(carrierCode: string, countryCode: string, type?: PickupPointSubtype): Promise<PickupPoint[]> {
        try {
            const params: Record<string, string> = { carrierCode, countryCode };
            if (type) params["type"] = type;

            const response = await this.axiosInstance.get<PickupPointsResponse>("/shipping-methods/pickup-points", {
                ...this.getAuthorizationHeader(),
                params,
            });
            return response.data.pickupPoints;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get courier services for a carrier and country
     * @param carrierCode - Carrier code (e.g. "omniva")
     * @param countryCode - Receiver country code (e.g. "EE")
     * @returns List of courier services. Use a service's `id` as `shippingMethod.id` when creating a shipment.
     */
    async getCourierServices(carrierCode: string, countryCode: string): Promise<CourierService[]> {
        try {
            const response = await this.axiosInstance.get<CourierServicesResponse>("/shipping-methods/courier-services", {
                ...this.getAuthorizationHeader(),
                params: { carrierCode, countryCode },
            });
            return response.data.courierServices;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get the shipping methods that can carry the given parcels on a route (weight/dimension limits applied)
     * @param request - Destination (and optional source) country and the parcels
     * @returns Shipping methods per country
     */
    async filterShippingMethodsByParcels(request: FilterShippingMethodsByParcelsRequest): Promise<CountryShippingMethods[]> {
        try {
            const { destination, source, parcels } = request;
            const params: Record<string, string> = { destination };
            if (source) params["source"] = source;

            const response = await this.axiosInstance.post<ShippingMethodsResponse>(
                "/shipping-methods/filter-by-parcels",
                { parcels },
                { ...this.getAuthorizationHeader(), params },
            );
            return response.data.countries;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Calculate shipping rates. Only carriers with a Montonio contract are included.
     * @param request - Destination country and parcels (each with its items)
     * @param filter - Optional carrier code / shipping method type filter
     * @returns Calculated rates
     */
    async getShippingRates(request: ShippingRatesRequest, filter?: ShippingRatesFilter): Promise<ShippingRatesResponse> {
        try {
            const params: Record<string, string> = {};
            if (filter?.carrierCode) params["carrierCode"] = filter.carrierCode;
            if (filter?.shippingMethodType) params["shippingMethodType"] = filter.shippingMethodType;

            const response = await this.axiosInstance.post<ShippingRatesResponse>(
                "/shipping-methods/rates",
                request,
                { ...this.getAuthorizationHeader(), params },
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    // -----------------------------------------------------------------------
    // Shipments
    // -----------------------------------------------------------------------

    /**
     * Create a shipment. By default it is registered with the carrier asynchronously (status `pending`);
     * set `synchronous: true` to get the final registration status in the response.
     * @param data - Shipment creation data
     * @returns Shipment details
     */
    async createShipment(data: CreateShipmentRequest): Promise<ShipmentResponse> {
        try {
            const { pickupPointId, ...body } = data;
            // Backward compatibility: v1-style `pickupPointId` -> v2 `shippingMethod.id`
            if (pickupPointId && body.shippingMethod.type === ShippingMethodType.PickupPoint) {
                body.shippingMethod = { ...body.shippingMethod, id: pickupPointId };
            }

            const response = await this.axiosInstance.post<ShipmentResponse>(
                "/shipments",
                body,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Update a shipment. Only possible in status `registrationFailed` or `registered`;
     * a failed shipment is re-registered automatically after the update.
     * @param shipmentId - Shipment ID
     * @param data - Fields to update
     * @returns Updated shipment
     */
    async updateShipment(shipmentId: string, data: UpdateShipmentRequest): Promise<ShipmentResponse> {
        try {
            const response = await this.axiosInstance.patch<ShipmentResponse>(
                `/shipments/${MontonioShippingClient.requireId(shipmentId)}`,
                data,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get shipment details
     * @param shipmentId - Shipment ID
     * @returns Shipment details (tracking info is in `parcels[].carrierParcelId` / `trackingLink`)
     */
    async getShipment(shipmentId: string): Promise<ShipmentResponse> {
        try {
            const response = await this.axiosInstance.get<ShipmentResponse>(
                `/shipments/${MontonioShippingClient.requireId(shipmentId)}`,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    // -----------------------------------------------------------------------
    // Label files
    // -----------------------------------------------------------------------

    /**
     * Create a label file (PDF) for up to 100 registered shipments.
     * Asynchronous by default (status `pending`); set `synchronous: true` to get `labelFileUrl` in the response.
     * The URL is valid for 5 minutes; call `getLabelFile()` for a fresh one.
     * @param request - Shipment IDs and layout options
     * @returns Label file
     */
    async createLabelFile(request: CreateLabelFileRequest): Promise<LabelFile> {
        try {
            if (!Array.isArray(request?.shipmentIds) || request.shipmentIds.length === 0) {
                throw new Error(ERRORS.MISSING_SHIPMENT_IDS);
            }
            if (request.shipmentIds.length > 100) throw new Error(ERRORS.TOO_MANY_SHIPMENT_IDS);

            const response = await this.axiosInstance.post<LabelFile>(
                "/label-files",
                request,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get a label file. `labelFileUrl` is filled in once the status is `ready` and is valid for 5 minutes.
     * @param labelFileId - Label file ID
     * @returns Label file
     */
    async getLabelFile(labelFileId: string): Promise<LabelFile> {
        try {
            const response = await this.axiosInstance.get<LabelFile>(
                `/label-files/${MontonioShippingClient.requireId(labelFileId)}`,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Get a shipping label download URL for a single shipment.
     *
     * Shipping API v2 has no per-shipment label endpoint, so this creates a **synchronous** label file
     * for the shipment (`POST /label-files` with `synchronous: true`) and returns its `labelFileUrl`.
     * Throws if the label file is not `ready` in the response.
     *
     * @deprecated Use `createLabelFile()` / `getLabelFile()`, which support multiple shipments and layout options.
     * @param shipmentId - Shipment ID (the shipment must be `registered`)
     * @returns Label download URL (valid for 5 minutes)
     */
    async getShipmentLabel(shipmentId: string): Promise<string> {
        const labelFile = await this.createLabelFile({ shipmentIds: [shipmentId], synchronous: true });
        if (labelFile.status !== `${LabelFileStatus.Ready}` || !labelFile.labelFileUrl) {
            throw new Error(`${ERRORS.LABEL_FILE_NOT_READY}(label file ${labelFile.id}, status: ${labelFile.status})`);
        }
        return labelFile.labelFileUrl;
    }

    // -----------------------------------------------------------------------
    // Webhooks
    // -----------------------------------------------------------------------

    /**
     * Create a webhook subscription (max. 10 per store; prefer one webhook for all events)
     * @param request - Notification URL and events
     * @returns Created webhook
     */
    async createWebhook(request: CreateShippingWebhookRequest): Promise<ShippingWebhook> {
        try {
            const response = await this.axiosInstance.post<ShippingWebhook>(
                "/webhooks",
                request,
                this.getAuthorizationHeader(),
            );
            return response.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * List the store's webhooks
     * @returns Webhooks
     */
    async listWebhooks(): Promise<ShippingWebhook[]> {
        try {
            const response = await this.axiosInstance.get<ShippingWebhooksResponse>("/webhooks", this.getAuthorizationHeader());
            return response.data.data;
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Delete a webhook
     * @param webhookId - Webhook ID
     */
    async deleteWebhook(webhookId: string): Promise<void> {
        try {
            await this.axiosInstance.delete(
                `/webhooks/${MontonioShippingClient.requireId(webhookId)}`,
                this.getAuthorizationHeader(),
            );
        } catch (error) {
            this.handleAxiosError(error);
        }
    }

    /**
     * Verify a shipping webhook notification and return the decoded event.
     * The notification body is `{ payload: "<JWT>" }`; the JWT is verified with your secret key (HS256).
     * @param body - The parsed POST body (`{ payload }`) or the payload JWT string itself
     * @returns Decoded event; narrow on `eventType`
     */
    // eslint-disable-next-line @typescript-eslint/require-await
    async validateShippingWebhook(body: ShippingWebhookBody | string): Promise<ShippingWebhookEvent> {
        const token = typeof body === "string" ? body : body?.payload;
        if (typeof token !== "string" || token.length === 0) throw new Error(ERRORS.SHIPPING_WEBHOOK_MISSING_PAYLOAD);

        const decoded = this.verifyToken<ShippingWebhookEvent>(token, ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        if (typeof decoded.eventType !== "string") throw new Error(ERRORS.SHIPPING_WEBHOOK_DECODE_FAILED);
        return decoded;
    }
}
