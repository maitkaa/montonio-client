import { CardPaymentMethod, Currency, Locale, PaymentLinkType, PaymentMethod, PaymentStatus, RefundStatus, WalletProvider } from "../enums";

export interface Address {
    firstName?: string;
    lastName?: string;
    email?: string;
    phoneNumber?: string;
    phoneCountry?: string;
    addressLine1?: string;
    addressLine2?: string;
    locality?: string;
    region?: string;
    postalCode?: string;
    country?: string;
    companyName?: string,
    companyLegalName?: string,
    companyRegCode?: string,
    companyVatNumber?: string
}

/** Address as returned by the API: fields that were not provided come back as `null`. */
export type OrderResponseAddress = { [K in keyof Address]: Address[K] | null };

export interface BlikOptions {
    preferredLocale: Locale;
}

export interface BnplOptions {
    period: number;
}

/**
 * @deprecated Not part of the current Montonio docs. Card payments need no method options;
 * use `PaymentMethod.ApplePay` / `PaymentMethod.GooglePay` to preselect a wallet.
 */
export interface CardPaymentsOptions {
    preferredMethod: CardPaymentMethod;
    preferredLocale: Locale;
}

/**
 * @deprecated Not part of the current Montonio docs.
 * Use `PaymentMethod.ApplePay` or `PaymentMethod.GooglePay` as the payment method instead.
 */
export interface MobileWalletOptions {
    preferredMethod: CardPaymentMethod.WALLET;
    preferredLocale?: Locale;
    preferredWallet?: WalletProvider;
}

/**
 * Payment link request data. See https://docs.montonio.com/api/stargate/guides/payment-links
 */
export interface PaymentLinkOptions {
    /** Amount, up to 2 decimal places */
    amount: number;
    currency: Currency;
    /** Shown on the payment page; also relayed to the bank for bank payments */
    description: string;
    locale: Locale;
    /** Ask the payer for first name, last name and email. Must be `true` when `showShippingOptions` is enabled. */
    askAdditionalInfo: boolean;
    /** When the link stops accepting payments. A `Date` is converted to an ISO 8601 string. */
    expiresAt: string | Date;
    /** Links are reusable by default. */
    type?: PaymentLinkType;
    notificationUrl?: string;
    returnUrl?: string;
    /** Bank code (bank payments only). Should be provided together with `preferredCountry`. */
    preferredProvider?: string;
    preferredCountry?: string;
    /** Can only be used with `one_time` payment links. */
    merchantReference?: string;
    /** Structured payment reference number (bank payments only) */
    paymentReference?: string;
    /** Show carrier / pickup point selection. Requires `askAdditionalInfo: true` and `customerCountry`. */
    showShippingOptions?: boolean;
    /** ISO 3166-1 alpha-2 country code. Required when `showShippingOptions` is `true`. */
    customerCountry?: string;
}

export interface PaymentLinkResponse {
    uuid: string;
    url: string;
    shortUrl: string;
    /**
     * @deprecated Use `url`. The API returns `url`; this alias is filled in by the client for backward compatibility.
     */
    paymentUrl: string;
}

export interface SessionResponse {
    /** Session UUID. Pass it to the Montonio JS SDK and as `sessionUuid` when creating the order. */
    uuid: string;
}

export interface LineItem {
    name: string;
    quantity: number;
    finalPrice: number;
}

export interface Order {
    merchantReference: string;
    returnUrl: string;
    notificationUrl: string;
    grandTotal: number;
    currency: Currency;
    payment: Payment;
    billingAddress?: Address;
    shippingAddress?: Address;
    lineItems?: LineItem[];
    locale?: Locale;
    /** Minutes the order can be paid for (5-44640). Defaults to 30 on Montonio's side. */
    expiresIn?: number;
    /** Required only for embedded card payments: the UUID returned by `createSession()` */
    sessionUuid?: string;
    /** Human-readable order reference. Defaults to `merchantReference`. */
    merchantReferenceDisplay?: string;
}

/** Refund as listed in `GET /orders/:uuid` (amounts are strings in this response). */
export interface OrderRefund {
    uuid: string;
    amount: string;
    status: `${RefundStatus}`;
    currency: Currency;
    createdAt: string;
    type: string;
}

export interface OrderResponse {
    uuid: string;
    paymentStatus: PaymentStatus;
    locale: Locale;
    merchantReference: string;
    merchantReferenceDisplay: string;
    merchantReturnUrl: string;
    merchantNotificationUrl: string;
    grandTotal: string;
    currency: Currency;
    paymentMethodType: PaymentMethod;
    /** Only present in the `POST /orders` response */
    storeUuid?: string;
    paymentIntents: PaymentIntent[];
    refunds: OrderRefund[];
    availableForRefund: number;
    isRefundableType: boolean;
    lineItems: LineItem[];
    billingAddress: OrderResponseAddress | null;
    shippingAddress: OrderResponseAddress | null;
    expiresAt: string | null;
    createdAt: string;
    storeName: string;
    businessName: string;
    /** `null` unless the order is `PENDING` */
    paymentUrl: string | null;
}

export interface Payment {
    method: PaymentMethod;
    /** Only needed for some methods (e.g. bank payments, BLIK, BNPL) */
    methodOptions?: PaymentOptions;
    methodDisplay?: string;
    locale?: Locale;
    currency: Currency;
    amount: number;
}

/** Decoded order token (return URL `order-token` or webhook `orderToken`) */
export interface PaymentDetails {
    uuid: string;
    accessKey: string;
    grandTotal: number;
    merchantReference: string;
    merchantReferenceDisplay: string;
    paymentStatus: PaymentStatus;
    paymentMethod: string;
    paymentProviderName: string | null;
    senderIban: string | null;
    senderName: string | null;
    currency: Currency;
    /** Present for orders created through a payment link */
    paymentLinkUuid?: string;
    iat: number;
    exp: number;
}

/** Decoded refund token (webhook `refundToken`) */
export interface RefundWebhookPayload {
    refundUuid: string;
    refundStatus: `${RefundStatus}`;
    /** e.g. `INSUFFICIENT_FUNDS`, `DECLINED`; present for `PENDING` (retrying) and `REJECTED` refunds */
    refundStatusDescription: string | null;
    accessKey: string;
    refundAmount: number;
    orderUuid: string;
    iat: number;
    exp: number;
}

export interface PaymentInitiationOptions {
    preferredProvider?: string;
    preferredCountry?: string;
    preferredLocale?: Locale;
    paymentDescription?: string;
    paymentReference?: string; //Structured payment reference number. This is a standardized reference number used for accounting purposes and will be validated by banks.
}

export type PaymentOptions =
    PaymentInitiationOptions
    | CardPaymentsOptions
    | MobileWalletOptions
    | BlikOptions
    | BnplOptions;

export interface PaymentIntent {
    uuid: string;
    paymentMethodType: PaymentMethod;
    paymentMethodMetadata: {
        preferredCountry?: string;
        preferredProvider?: string;
        preferredLocale?: string;
        paymentDescription?: string;
        [key: string]: unknown;
    };
    amount: string;
    currency: Currency;
    status: PaymentStatus;
    /** `null` until the payment has been processed */
    serviceFee: string | null;
    serviceFeeCurrency: Currency;
    createdAt: string;
}
