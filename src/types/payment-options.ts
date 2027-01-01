export interface BankLinkProviders {
    supportedCurrencies: string[];
    paymentMethods: PaymentMethodsEntity[];
}

export interface OtherPaymentInitiation {
    processor: string;
    logoUrl: string;
    /** Present on card and wallet methods */
    requiredToBeEnabled?: boolean;
}

export interface PaymentInitiation {
    processor: string;
    setup: Setup;
}

export interface PaymentMethods {
    paymentInitiation: PaymentInitiation;
    cardPayments: OtherPaymentInitiation;
    blik: OtherPaymentInitiation;
    bnpl: OtherPaymentInitiation;
    hirePurchase: OtherPaymentInitiation;
    applePay?: OtherPaymentInitiation;
    googlePay?: OtherPaymentInitiation;
    mobilePay?: OtherPaymentInitiation;
}

export interface PaymentMethodsEntity {
    name: string;
    logoUrl: string;
    supportedCurrencies: string[];
    /** Not in the documented response; may be absent */
    uiPosition?: number;
    code: string;
}

export interface PaymentMethodsResponse {
    /** Store UUID */
    id: string;
    /** @deprecated The API returns `id`, not `uuid`. */
    uuid?: string;
    name: string;
    paymentMethods: PaymentMethods;
}

export interface Setup {
    [key: string]: BankLinkProviders;
}
