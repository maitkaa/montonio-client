import {
    AdditionalServiceCode,
    CourierServiceType,
    LabelFileStatus,
    LabelOrderBy,
    LabelPageSize,
    LockerSize,
    ParcelHandoverMethod,
    PickupPointSubtype,
    ShipmentStatus,
    ShippingMethodType,
    ShippingWebhookEventType,
} from "../enums";

// ---------------------------------------------------------------------------
// Carriers
// ---------------------------------------------------------------------------

export interface CarrierContract {
    id: string;
    carrierId: string;
    country: string;
    lastUsedParcelNumber: number | null;
    daysAllowedForReturns: number | null;
    isDirectContract: boolean;
    createdAt: string;
    returnsAllowed: boolean;
    /** Unisend only: `COURIER`, `LOCKER` or `null` */
    parcelHandoverMethod: string | null;
    defaultLockerSize: `${LockerSize}` | null;
    logisticsContractNumber: string | null;
    credentials: {
        username: string | null;
    };
}

export interface Carrier {
    id: string;
    code: string;
    name: string;
    logoUrl: string;
    /** `null` when no contracts are activated for this carrier */
    contracts: CarrierContract[] | null;
    /** Whether the carrier supports Montonio contracts (required for rate calculation) */
    hasMontonioContract: boolean;
    supportedContractTypes: Array<"DIRECT" | "MONTONIO">;
}

export interface CarriersResponse {
    carriers: Carrier[];
}

// ---------------------------------------------------------------------------
// Shipping methods
// ---------------------------------------------------------------------------

export type ShippingMethodSubtypeCode = `${PickupPointSubtype}` | `${CourierServiceType}`;

export interface ShippingMethodConstraints {
    /** When `true`, `length`, `width` and `height` are required for every parcel */
    parcelDimensionsRequired: boolean;
}

export interface ShippingMethod {
    type: ShippingMethodType;
    /** Present in `GET /shipping-methods`; omitted by `POST /shipping-methods/filter-by-parcels` */
    subtypes?: Array<{ code: ShippingMethodSubtypeCode }>;
    constraints: ShippingMethodConstraints;
}

export interface CarrierShippingMethods {
    carrierCode: string;
    shippingMethods: ShippingMethod[];
}

export interface CountryShippingMethods {
    countryCode: string;
    carriers: CarrierShippingMethods[];
}

/** Response of `GET /shipping-methods` and `POST /shipping-methods/filter-by-parcels` */
export interface ShippingMethodsResponse {
    countries: CountryShippingMethods[];
}

export interface AvailableAdditionalService {
    code: `${AdditionalServiceCode}`;
}

export interface PickupPoint {
    /** Use as `shippingMethod.id` when creating a shipment */
    id: string;
    name: string;
    type: PickupPointSubtype;
    streetAddress: string;
    locality: string;
    postalCode: string;
    carrierCode: string;
    /** Additional services that can be used with this pickup point */
    additionalServices: AvailableAdditionalService[];
    /** Not in the v2 docs; may be absent */
    country?: string;
    /** Not in the v2 docs; may be absent */
    latitude?: number;
    /** Not in the v2 docs; may be absent */
    longitude?: number;
}

export interface PickupPointsResponse {
    pickupPoints: PickupPoint[];
    countryCode: string;
}

export interface CourierService {
    /** Use as `shippingMethod.id` when creating a shipment */
    id: string;
    name: string;
    type: CourierServiceType;
    carrierCode: string;
    additionalServices: AvailableAdditionalService[];
}

export interface CourierServicesResponse {
    courierServices: CourierService[];
    countryCode: string;
}

export interface FilterShippingMethodsByParcelsRequest {
    /** Destination country code */
    destination: string;
    /** Source country code. Defaults to the store's default shipping address. */
    source?: string;
    parcels: ShipmentParcel[];
}

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

export interface ShippingRateItem {
    length: number;
    width: number;
    height: number;
    /** Defaults to `cm` */
    dimensionUnit?: "cm" | "m" | "mm";
    weight: number;
    /** Defaults to `kg` */
    weightUnit?: "kg" | "g";
    /** Defaults to 1, max 1000 */
    quantity?: number;
}

export interface ShippingRateParcel {
    items: ShippingRateItem[];
}

export interface ShippingRatesRequest {
    /** Destination country code */
    destination: string;
    parcels: ShippingRateParcel[];
}

export interface ShippingRatesFilter {
    carrierCode?: string;
    shippingMethodType?: ShippingMethodType;
}

export interface ShippingRateEstimatedParcel {
    length: number;
    width: number;
    height: number;
    dimensionUnit: string;
    actualWeight: number;
    volumetricWeight: number;
    chargeableWeight: number;
    weightUnit: string;
    bufferApplied: number;
}

export interface ShippingRateSubtype {
    code: ShippingMethodSubtypeCode;
    /** Rate formatted to 2 decimal places, e.g. `"2.50"` */
    rate: string;
    currency: string;
    operators?: unknown[];
}

export interface ShippingRatesResponse {
    calculationDetails: {
        estimatedParcels: ShippingRateEstimatedParcel[];
    };
    destination: string;
    carriers: Array<{
        carrierCode: string;
        shippingMethods: Array<{
            type: ShippingMethodType;
            subtypes: ShippingRateSubtype[];
        }>;
    }>;
}

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

export interface ShipmentReceiver {
    /** Full name */
    name: string;
    firstName?: string;
    lastName?: string;
    companyName?: string;
    email?: string;
    /** Country calling code, e.g. `372` */
    phoneCountryCode: string;
    phoneNumber: string;
    /** Required for courier shipments */
    streetAddress?: string;
    /** Required for courier shipments */
    locality?: string;
    region?: string;
    /** Required for courier shipments */
    postalCode?: string;
    /** Required for courier shipments */
    country?: string;
}

export interface ShipmentSender {
    name: string;
    companyName?: string;
    streetAddress: string;
    locality: string;
    region?: string;
    postalCode: string;
    country: string;
    phoneCountryCode: string;
    phoneNumber: string;
    email?: string;
}

export interface ShipmentParcel {
    /** kg, up to 2 decimal places */
    weight: number;
    /** metres */
    width?: number;
    /** metres */
    height?: number;
    /** metres */
    length?: number;
}

export interface ShipmentAdditionalService {
    code: AdditionalServiceCode;
    /** Required for `cod`: amount between 0.01 and 10000 */
    params?: {
        amount: number;
    };
}

export interface ShipmentShippingMethod {
    type: ShippingMethodType;
    /** Pickup point ID or courier service ID */
    id: string;
    /** Check availability via `getPickupPoints()` / `getCourierServices()` first */
    additionalServices?: ShipmentAdditionalService[];
    /** Unisend only */
    parcelHandoverMethod?: ParcelHandoverMethod;
    /** Unisend, Latvian Post and SmartPosti */
    lockerSize?: LockerSize;
}

export interface ShipmentProduct {
    sku: string;
    name: string;
    quantity: number;
    barcode?: string;
    price?: number;
    /** ISO 4217 currency code */
    currency?: string;
    attributes?: Record<string, string>;
    imageUrl?: string;
    storeProductUrl?: string;
    description?: string;
}

export interface CreateShipmentRequest {
    merchantReference?: string;
    shippingMethod: ShipmentShippingMethod;
    receiver: ShipmentReceiver;
    /** Defaults to the store's sender details */
    sender?: ShipmentSender;
    parcels: ShipmentParcel[];
    products?: ShipmentProduct[];
    /** UUID of the Montonio payment order, to link the shipment to it */
    montonioOrderUuid?: string;
    orderComment?: string;
    /** Register with the carrier before responding (default: `false`, i.e. asynchronous) */
    synchronous?: boolean;
    /**
     * @deprecated Not a Shipping API v2 field. Put the pickup point ID in `shippingMethod.id` instead.
     * For backward compatibility the client moves this value into `shippingMethod.id` for
     * pickup point shipments and never sends `pickupPointId` to the API.
     */
    pickupPointId?: string;
}

/** Only shipments in status `registrationFailed` or `registered` can be updated. Products cannot be updated. */
export interface UpdateShipmentRequest {
    shippingMethod?: ShipmentShippingMethod;
    parcels?: ShipmentParcel[];
    receiver?: Partial<ShipmentReceiver>;
    sender?: Partial<ShipmentSender>;
}

export interface ShipmentContactResponse {
    id: string;
    name: string | null;
    firstName?: string | null;
    lastName?: string | null;
    companyName: string | null;
    streetAddress: string | null;
    locality: string | null;
    region: string | null;
    postalCode: string | null;
    country: string | null;
    phoneCountryCode: string | null;
    phoneNumber: string | null;
    email: string | null;
}

export interface ShipmentParcelResponse {
    id: string;
    weight: number;
    length: number | null;
    height: number | null;
    width: number | null;
    /** Carrier's tracking number; `null` until the shipment is registered */
    carrierParcelId: string | null;
    /** Public tracking URL; `null` until the shipment is registered */
    trackingLink: string | null;
    /** Label-free drop-off code, when the carrier issues one */
    dropOffPin?: string | null;
}

export interface ShipmentShippingMethodResponse {
    id: string;
    type: ShippingMethodType;
    carrierCode: string;
    countryCode: string;
}

export interface ShipmentProductResponse {
    id: string;
    createdAt: string;
    sku: string;
    name: string;
    quantity: number;
    barcode?: string | null;
    [key: string]: unknown;
}

export interface ShipmentResponse {
    id: string;
    createdAt: string;
    status: `${ShipmentStatus}`;
    montonioOrderUuid: string | null;
    merchantReference: string | null;
    sender: ShipmentContactResponse | null;
    receiver: ShipmentContactResponse;
    parcels: ShipmentParcelResponse[];
    shippingMethod: ShipmentShippingMethodResponse;
    carrierShipmentId: string | null;
    store: {
        id: string;
    };
    products: ShipmentProductResponse[] | null;
}

// ---------------------------------------------------------------------------
// Label files
// ---------------------------------------------------------------------------

export interface CreateLabelFileRequest {
    /** Up to 100 shipment IDs. Shipments must be `registered`. */
    shipmentIds: string[];
    pageSize?: LabelPageSize;
    labelsPerPage?: 1 | 4 | 6 | 8;
    orderLabelsBy?: LabelOrderBy;
    /** Generate the file before responding so `labelFileUrl` is filled in (default: `false`) */
    synchronous?: boolean;
}

export interface LabelFile {
    id: string;
    status: `${LabelFileStatus}`;
    pageSize: `${LabelPageSize}`;
    /** The API has returned this both as a number and as a string */
    labelsPerPage: number | string;
    orderLabelsBy: `${LabelOrderBy}`;
    /** Download URL, valid for 5 minutes. `null` until the file is `ready`. */
    labelFileUrl: string | null;
}

/**
 * @deprecated `GET /shipments/{id}/label` does not exist in Shipping API v2. Use label files instead.
 */
export interface ShipmentLabelResponse {
    url: string;
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

export interface CreateShippingWebhookRequest {
    url: string;
    enabledEvents: ShippingWebhookEventType[];
}

export interface ShippingWebhook {
    id: string;
    createdAt: string;
    url: string;
    enabledEvents: `${ShippingWebhookEventType}`[];
}

export interface ShippingWebhooksResponse {
    data: ShippingWebhook[];
}

interface ShippingWebhookEventBase {
    eventId: string;
    /** ISO 8601 timestamp of the event */
    created: string;
    iat: number;
    exp: number;
}

export interface ShipmentWebhookEvent extends ShippingWebhookEventBase {
    eventType:
        | ShippingWebhookEventType.ShipmentRegistered
        | ShippingWebhookEventType.ShipmentRegistrationFailed
        | ShippingWebhookEventType.ShipmentLabelsCreated
        | ShippingWebhookEventType.ShipmentStatusUpdated;
    shipmentId: string;
    data: ShipmentResponse;
}

export interface LabelFileWebhookEvent extends ShippingWebhookEventBase {
    eventType:
        | ShippingWebhookEventType.LabelFileReady
        | ShippingWebhookEventType.LabelFileCreationFailed;
    labelFileId: string;
    data: LabelFile;
}

/** Decoded shipping webhook token. Narrow on `eventType`. */
export type ShippingWebhookEvent = ShipmentWebhookEvent | LabelFileWebhookEvent;

/** Body of a shipping webhook notification POST */
export interface ShippingWebhookBody {
    payload: string;
}
