export enum PaymentMethod {
    PaymentInitiation = "paymentInitiation",
    CardPayments = "cardPayments",
    /** Preselects Apple Pay in the gateway. Enabled together with card payments. */
    ApplePay = "applePay",
    /** Preselects Google Pay in the gateway. Enabled together with card payments. */
    GooglePay = "googlePay",
    /** MobilePay (Finland, EUR only) */
    MobilePay = "mobilePay",
    Blik = "blik",
    HirePurchase = "hirePurchase",
    Bnpl = "bnpl"
}

export enum Locale {
    De = "de",
    En = "en",
    Et = "et",
    Fi = "fi",
    Lt = "lt",
    Lv = "lv",
    Pl = "pl",
    Ru = "ru"
}

export enum PaymentStatus {
    PENDING = "PENDING",
    PAID = "PAID",
    VOIDED = "VOIDED",
    PARTIALLY_REFUNDED = "PARTIALLY_REFUNDED",
    REFUNDED = "REFUNDED",
    ABANDONED = "ABANDONED",
    AUTHORIZED = "AUTHORIZED",
}

export enum RefundStatus {
    PENDING = "PENDING",
    PROCESSING = "PROCESSING",
    SUCCESSFUL = "SUCCESSFUL",
    REJECTED = "REJECTED",
    CANCELED = "CANCELED",
}

export enum CardPaymentMethod {
    WALLET = "wallet",
    CARD = "card",
}

export enum Currency {
    EUR = "EUR",
    PLN = "PLN",
}

export enum PayoutOrderByOptions {
    CREATED_AT = "createdAt",
    SETTLEMENT_TYPE = "settlementType",
    TOTAL_AMOUNT = "totalAmount",
    STATUS = "status"
}

export enum PayoutOutputType {
    EXCEL = "excel",
    JSON = "json",
    CSV = "csv",
    /**
     * @deprecated `xml` is not a documented export type (the API documents `excel`, `json` and `csv`)
     * and may be rejected by Montonio. Kept only so existing code keeps compiling.
     */
    XML = "xml"
}

export enum WalletProvider {
    ApplePay = "applePay",
    GooglePay = "googlePay"
}

export enum PaymentLinkType {
    OneTime = "one_time",
    Reusable = "reusable",
}

// ---------------------------------------------------------------------------
// Shipping (API v2)
// ---------------------------------------------------------------------------

export enum ShippingMethodType {
    PickupPoint = "pickupPoint",
    Courier = "courier",
    /** @deprecated Use `ShippingMethodType.Courier`. Same value. */
    // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values -- intentional backward-compatible alias
    CourierDelivery = "courier",
}

export enum PickupPointSubtype {
    ParcelMachine = "parcelMachine",
    ParcelShop = "parcelShop",
    PostOffice = "postOffice",
}

export enum CourierServiceType {
    Standard = "standard",
    StandardB2B = "standardB2B",
}

export enum AdditionalServiceCode {
    /** Cash on delivery. Requires `params.amount`. */
    Cod = "cod",
    AgeVerification = "ageVerification",
}

export enum LockerSize {
    XS = "XS",
    S = "S",
    M = "M",
    L = "L",
    XL = "XL",
}

/** Unisend only */
export enum ParcelHandoverMethod {
    CourierPickUp = "courierPickUp",
    TerminalDropOff = "terminalDropOff",
}

export enum ShipmentStatus {
    Pending = "pending",
    Registered = "registered",
    RegistrationFailed = "registrationFailed",
    LabelsCreated = "labelsCreated",
    InTransit = "inTransit",
    AwaitingCollection = "awaitingCollection",
    Delivered = "delivered",
    Returned = "returned",
}

export enum LabelFileStatus {
    Pending = "pending",
    Ready = "ready",
    Failed = "failed",
}

export enum LabelPageSize {
    A4 = "A4",
    A6 = "A6",
}

export enum LabelOrderBy {
    Carrier = "carrier",
    CreatedAt = "createdAt",
}

export enum ShippingWebhookEventType {
    ShipmentRegistered = "shipment.registered",
    ShipmentRegistrationFailed = "shipment.registrationFailed",
    ShipmentLabelsCreated = "shipment.labelsCreated",
    ShipmentStatusUpdated = "shipment.statusUpdated",
    LabelFileReady = "labelFile.ready",
    LabelFileCreationFailed = "labelFile.creationFailed",
}
