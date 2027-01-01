# Unofficial Montonio API Client

![CI](https://github.com/maitkaa/montonio-client/actions/workflows/test-build.yml/badge.svg)
[![npm version](https://badgen.net/npm/v/@almightytech/montonio-client)](https://www.npmjs.com/package/@almightytech/montonio-client)
![GitHub release](https://badgen.net/github/release/maitkaa/montonio-client)

An unofficial TypeScript client for the [Montonio API](https://docs.montonio.com/introduction): payments (Stargate API), payment links, embedded card sessions, refunds, webhook validation, payouts and Shipping API v2.

See [docs/api-coverage.md](docs/api-coverage.md) for an endpoint-by-endpoint coverage matrix against the official docs.

## Installation

```bash
npm install --save @almightytech/montonio-client
```

Requires Node.js 18 or newer. Both CommonJS (`require`) and ES module (`import`) builds are published.

> **Upgrading?** This release fixes several places where the client did not match the real API, which changes some types and behaviour. See [Breaking changes](#breaking-changes).

## Usage

### Payments Client

```typescript
import { MontonioClient, Currency, PaymentMethod, Locale } from '@almightytech/montonio-client';

const client = new MontonioClient({
    accessKey: 'your-access-key',
    secretKey: 'your-secret-key',
    sandbox: true, // defaults to true (sandbox mode)
});
```

#### Create an Order

```typescript
const paymentUrl = await client.createOrder({
    merchantReference: 'ORDER-001',
    returnUrl: 'https://yourstore.com/return',
    notificationUrl: 'https://yourstore.com/webhooks/montonio',
    grandTotal: 99.99,
    currency: Currency.EUR,
    locale: Locale.En,
    expiresIn: 60, // optional: minutes the order can be paid for (5–44640, default 30)
    payment: {
        method: PaymentMethod.PaymentInitiation,
        currency: Currency.EUR,
        amount: 99.99,
        methodOptions: {
            preferredProvider: 'LHVBEE22', // bank code from getPaymentMethods()
            preferredCountry: 'EE',
        },
    },
});
// Redirect customer to paymentUrl
```

`createOrder()` returns only the payment URL. Use `createOrderWithDetails()` to get the whole created order, including its Montonio `uuid` (needed for `getOrder()` and `createRefund()`):

```typescript
const order = await client.createOrderWithDetails(orderData);
// order.uuid, order.paymentUrl, order.paymentStatus, ...
```

#### Payment Methods

`methodOptions` is optional. Card payments, Apple Pay, Google Pay, MobilePay and hire purchase don't need it.

```typescript
// Card payments (Apple Pay / Google Pay are also offered inside this flow)
payment: { method: PaymentMethod.CardPayments, currency: Currency.EUR, amount: 99.99 }

// Send the shopper straight to a wallet
payment: { method: PaymentMethod.ApplePay, currency: Currency.EUR, amount: 99.99 }
payment: { method: PaymentMethod.GooglePay, currency: Currency.EUR, amount: 99.99 }

// MobilePay (Finland, EUR only)
payment: { method: PaymentMethod.MobilePay, currency: Currency.EUR, amount: 99.99 }

// BLIK (PLN only)
payment: {
    method: PaymentMethod.Blik,
    currency: Currency.PLN,
    amount: 99.99,
    methodOptions: { preferredLocale: Locale.Pl },
}

// Buy Now Pay Later (1 = pay next month, 2 or 3 = split into instalments)
payment: {
    method: PaymentMethod.Bnpl,
    currency: Currency.EUR,
    amount: 200.00,
    methodOptions: { period: 3 },
}

// Hire Purchase (€100–€10,000)
payment: { method: PaymentMethod.HirePurchase, currency: Currency.EUR, amount: 1500.00 }
```

> The old wallet options (`methodOptions: { preferredMethod: CardPaymentMethod.WALLET, preferredWallet: ... }`) are no longer in Montonio's docs. They still compile but are deprecated. Use `PaymentMethod.ApplePay` / `PaymentMethod.GooglePay` instead.

#### Embedded Card Payments (Sessions)

```typescript
// 1. Server side: create a session and pass its uuid to the Montonio JS SDK
const { uuid: sessionUuid } = await client.createSession();

// 2. When the shopper submits the card form, create the order with the session UUID
const order = await client.createOrderWithDetails({
    ...orderData,
    sessionUuid,
    payment: { method: PaymentMethod.CardPayments, currency: Currency.EUR, amount: 99.99 },
});
```

#### Create a Payment Link

Payment links are shareable URLs that let customers pay without a full checkout flow.

```typescript
import { PaymentLinkType } from '@almightytech/montonio-client';

const link = await client.createPaymentLink({
    amount: 50.00,
    currency: Currency.EUR,
    description: 'Invoice payment',       // required
    locale: Locale.En,                    // required
    askAdditionalInfo: true,              // required: ask payer for name and email
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // required: Date or ISO 8601 string
    type: PaymentLinkType.OneTime,        // optional: links are reusable by default
    merchantReference: 'INVOICE-001',     // optional, only allowed for one-time links
    notificationUrl: 'https://yourstore.com/webhooks/montonio', // optional
    returnUrl: 'https://yourstore.com/return',                  // optional
    preferredProvider: 'LHVBEE22',        // optional: skip bank selection (bank payments only)
    preferredCountry: 'EE',
});

// link.url      — send to the customer
// link.shortUrl — shorter version of the same link
// link.uuid     — store it; orders paid through the link carry it as `paymentLinkUuid`
```

Shipping options on the payment page need `showShippingOptions: true`, `askAdditionalInfo: true` and a `customerCountry`. The client rejects the request before sending it if one of them is missing.

#### Validate Webhooks

Montonio sends order and refund notifications to the same `notificationUrl`. Order webhooks carry an `orderToken`, refund webhooks a `refundToken`:

```typescript
import { PaymentStatus, RefundStatus } from '@almightytech/montonio-client';

app.post('/webhooks/montonio', async (req, res) => {
    const { orderToken, refundToken } = req.body;

    if (orderToken) {
        const payment = await client.validateWebhook(orderToken);
        if (payment.paymentStatus === PaymentStatus.PAID) {
            // Fulfil the order (payment.uuid, payment.merchantReference, payment.paymentLinkUuid, ...)
        }
    } else if (refundToken) {
        const refund = await client.validateRefundWebhook(refundToken);
        if (refund.refundStatus === RefundStatus.REJECTED) {
            console.warn(refund.refundStatusDescription); // e.g. INSUFFICIENT_FUNDS
        }
    }
    res.sendStatus(200);
});
```

Tokens are verified with your secret key (HS256 only), and the `accessKey` in the token must match yours. For the return URL, validate the `order-token` query parameter with `client.validateOrder(token)` or `client.isOrderPaid(token)`.

#### Refunds

```typescript
// Store the idempotency key with the refund in your DB and reuse it on retries,
// so a retried request can never create a second refund.
const idempotencyKey = crypto.randomUUID();
const refund = await client.createRefund('order-uuid', 49.99, { idempotencyKey });

// Without options a fresh idempotency key is generated on every call
const refund2 = await client.createRefund('order-uuid', 10);
```

#### Other Methods

```typescript
import { PayoutOutputType } from '@almightytech/montonio-client';

// Get available payment methods (banks per country, cards, wallets, ...) for your store
const methods = await client.getPaymentMethods();

// Retrieve an order by UUID
const order = await client.getOrder('order-uuid');

// List payouts (requires storeUuid in options)
const payouts = await client.listPayouts({ limit: 50, offset: 0, order: 'DESC' });

// Export the payments of a payout: EXCEL, JSON or CSV
const url = await client.exportPayments('payout-uuid', PayoutOutputType.CSV);

// Get store balances
const balances = await client.getStoreBalances();
```

---

### Shipping Client (Shipping API v2)

```typescript
import {
    MontonioShippingClient,
    ShippingMethodType,
    PickupPointSubtype,
} from '@almightytech/montonio-client';

const shipping = new MontonioShippingClient({
    accessKey: 'your-access-key',
    secretKey: 'your-secret-key',
    sandbox: true, // https://sandbox-shipping.montonio.com/api/v2
});
```

#### Carriers and Shipping Methods

```typescript
const carriers = await shipping.getCarriers();
// [{ id, code, name, logoUrl, contracts, hasMontonioContract, supportedContractTypes }]

const countries = await shipping.getShippingMethods();
// [{ countryCode: 'EE', carriers: [{ carrierCode: 'omniva', shippingMethods: [
//     { type: 'pickupPoint', subtypes: [{ code: 'parcelMachine' }], constraints: { parcelDimensionsRequired: false } }
// ] }] }]

// Only the methods that can carry these parcels on this route
const available = await shipping.filterShippingMethodsByParcels({
    destination: 'EE',
    source: 'EE', // optional, defaults to the store's address
    parcels: [{ weight: 2, length: 0.61, height: 0.36, width: 0.43 }], // kg / metres
});
```

#### Pickup Points and Courier Services

The `id` of a pickup point or courier service is what goes into `shippingMethod.id` when you create a shipment.

```typescript
const points = await shipping.getPickupPoints('omniva', 'EE');
const parcelMachines = await shipping.getPickupPoints('omniva', 'EE', PickupPointSubtype.ParcelMachine);
// [{ id, name, type: 'parcelMachine', streetAddress, locality, postalCode, carrierCode, additionalServices }]

const courierServices = await shipping.getCourierServices('omniva', 'EE');
// [{ id, name, type: 'standard', carrierCode, additionalServices }]
```

#### Shipping Rates

Only carriers with a Montonio contract are included.

```typescript
const rates = await shipping.getShippingRates(
    {
        destination: 'EE',
        parcels: [{ items: [{ length: 20, width: 15, height: 10, dimensionUnit: 'cm', weight: 0.5, weightUnit: 'kg' }] }],
    },
    { shippingMethodType: ShippingMethodType.PickupPoint }, // optional filter (also carrierCode)
);
// rates.carriers[0].shippingMethods[0].subtypes[0] -> { code: 'parcelMachine', rate: '2.50', currency: 'EUR' }
```

#### Create and Update a Shipment

```typescript
import { AdditionalServiceCode } from '@almightytech/montonio-client';

const shipment = await shipping.createShipment({
    merchantReference: 'ORDER-001',
    montonioOrderUuid: order.uuid, // optional: link to a Montonio payment order
    shippingMethod: {
        type: ShippingMethodType.PickupPoint,
        id: parcelMachines[0].id, // pickup point ID (or courier service ID for couriers)
        additionalServices: [{ code: AdditionalServiceCode.Cod, params: { amount: 25.5 } }], // optional
    },
    receiver: {
        name: 'Jane Doe',
        email: 'jane@example.com',
        phoneCountryCode: '372',
        phoneNumber: '55512345',
        // streetAddress, locality, postalCode and country are required for courier shipments
    },
    // sender: { name, streetAddress, locality, postalCode, country, phoneCountryCode, phoneNumber }
    //   optional, defaults to your store's sender details
    parcels: [{ weight: 1.5 }],
    products: [{ sku: 'SKU-1', name: 'Hoverboard', quantity: 1, price: 99.99, currency: 'EUR' }], // optional
    synchronous: true, // optional: wait for carrier registration (default: async, status "pending")
});

// shipment.id, shipment.status ('pending' | 'registered' | 'registrationFailed' | ...)
// Tracking is per parcel once registered:
// shipment.parcels[0].carrierParcelId, shipment.parcels[0].trackingLink, shipment.parcels[0].dropOffPin

const details = await shipping.getShipment(shipment.id);

// Only in status 'registrationFailed' or 'registered'; a failed shipment is re-registered automatically
await shipping.updateShipment(shipment.id, {
    receiver: { phoneCountryCode: '372', phoneNumber: '53334770' },
});
```

#### Labels

Create a label file (a PDF with the labels of up to 100 registered shipments):

```typescript
import { LabelPageSize, LabelOrderBy } from '@almightytech/montonio-client';

const labelFile = await shipping.createLabelFile({
    shipmentIds: [shipment.id],
    pageSize: LabelPageSize.A4,  // optional: A4 or A6
    labelsPerPage: 4,            // optional: 1, 4, 6 or 8
    orderLabelsBy: LabelOrderBy.Carrier, // optional
    synchronous: true,           // optional: get labelFileUrl in the response
});

// Asynchronous flow: wait for the labelFile.ready webhook (or poll), then fetch the URL
const file = await shipping.getLabelFile(labelFile.id);
// file.labelFileUrl is valid for 5 minutes; call getLabelFile() again for a fresh one
```

`getShipmentLabel(shipmentId)` is **deprecated**. Shipping API v2 has no per-shipment label endpoint, so it now creates a synchronous label file for that one shipment and returns its URL. It throws if the file isn't ready in the response.

#### Shipping Webhooks

```typescript
import { ShippingWebhookEventType } from '@almightytech/montonio-client';

// Register one webhook for all the events you need (max. 10 per store)
await shipping.createWebhook({
    url: 'https://yourstore.com/webhooks/montonio-shipping',
    enabledEvents: Object.values(ShippingWebhookEventType),
});

const webhooks = await shipping.listWebhooks();
await shipping.deleteWebhook(webhooks[0].id);

// Notification handler: the body is { payload: "<JWT>" }
app.post('/webhooks/montonio-shipping', async (req, res) => {
    const event = await shipping.validateShippingWebhook(req.body); // verifies the JWT with your secret key

    switch (event.eventType) {
        case ShippingWebhookEventType.ShipmentRegistered:
            console.log(event.shipmentId, event.data.parcels[0].trackingLink);
            break;
        case ShippingWebhookEventType.LabelFileReady:
            console.log(event.labelFileId); // fetch the URL with getLabelFile()
            break;
    }
    res.sendStatus(200);
});
```

---

## Configuration Options

### `MontonioClientOptions`

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `accessKey` | `string` | ✓ | Your Montonio access key |
| `secretKey` | `string` | ✓ | Your Montonio secret key |
| `sandbox` | `boolean` | | Use sandbox environment (default: `true`) |
| `url` | `string` | | Override base URL |
| `endpoints` | `object` | | Override individual endpoint paths (merged with the defaults) |
| `storeUuid` | `string` | | Required for payout statistics |

### `MontonioShippingClientOptions`

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `accessKey` | `string` | ✓ | Your Montonio access key |
| `secretKey` | `string` | ✓ | Your Montonio secret key |
| `sandbox` | `boolean` | | Use sandbox environment (default: `true`) |
| `url` | `string` | | Override base URL. Must include the version, e.g. `https://shipping.montonio.com/api/v2` |

---

## Error Handling

The client throws `ApiError` for API-level failures and `NetworkError` for connection issues. `ApiError` carries the HTTP `status` and the raw response body in `data`:

```typescript
import { ApiError, NetworkError } from '@almightytech/montonio-client';

try {
    const shipment = await shipping.createShipment(data);
} catch (error) {
    if (error instanceof ApiError) {
        if (error.status === 409) {
            // Shipment already exists
        }
        console.error('Montonio API error:', error.status, error.message, error.data);
    } else if (error instanceof NetworkError) {
        console.error('Network error:', error.message);
    }
}
```

Input validation done by the client (for example invalid amounts or missing required combinations) throws a plain `Error`. The messages are in the exported `ERRORS` object.

---

## Breaking changes

This release aligns the client with the current [Montonio documentation](https://docs.montonio.com). Where the old behaviour didn't match the real API it has been fixed, even though that changes types or behaviour. Backward-compatible aliases are kept where that was cheap and safe.

### Shipping client

The shipping client used to call `https://shipping.montonio.com/api` without `/v2`, which is not the Shipping API v2 base path, so its requests did not reach the documented endpoints. Code that depended on the old response shapes was therefore not working against the real API.

- **Base URL** is now `https://shipping.montonio.com/api/v2` (sandbox: `https://sandbox-shipping.montonio.com/api/v2`). A custom `url` must include `/v2`.
- **`ShippingMethodType.PickupPoint`** is now `"pickupPoint"` (was `"pickup_point"`). `ShippingMethodType.Courier` was added; `CourierDelivery` stays as a deprecated alias with the same value `"courier"`.
- **`PickupPointSubtype`** values are camelCase: `parcelMachine`, `parcelShop`, `postOffice` (were snake_case).
- **`getPickupPoints()`** calls `/shipping-methods/pickup-points` (was `/pickup-points`). `PickupPoint` now has `additionalServices`; `country`, `latitude` and `longitude` are optional because v2 does not document them.
- **`getShippingMethods()`** returns the v2 structure `CountryShippingMethods[]` (`[{ countryCode, carriers: [{ carrierCode, shippingMethods: [{ type, subtypes, constraints }] }] }]`) instead of a flat `ShippingMethod[]` with `uuid`/`name`/`supportedCountries`.
- **`Carrier`** no longer has `supportedCountries`. It has `id`, `contracts`, `hasMontonioContract` and `supportedContractTypes`.
- **`ShipmentResponse`** uses the v2 shape: `id` (not `uuid`), `status`, `sender`, `receiver`, `parcels[]` with `carrierParcelId` / `trackingLink` / `dropOffPin`, `shippingMethod`, `store`, `products`. `trackingCode`, `trackingUrl`, `labelUrl`, `carrier` and `shippingMethodType` were removed.
- **`CreateShipmentRequest.pickupPointId`** is deprecated. It isn't a v2 field; the pickup point ID belongs in `shippingMethod.id`. If you still pass it for a pickup point shipment, the client copies it into `shippingMethod.id` and never sends `pickupPointId`. `merchantReference` and `receiver.email` are now optional, as documented.
- **`getShipmentLabel()`** is deprecated. It now creates a synchronous label file (`POST /label-files`) instead of calling the non-existent `GET /shipments/{id}/label`, and throws if the label file isn't ready.

### Payments client

- **`createPaymentLink()` request:** `description`, `locale`, `askAdditionalInfo` and `expiresAt` are now required, as in the docs. `merchantReference`, `returnUrl` and `notificationUrl` are optional. `merchantReference` is only accepted with `type: PaymentLinkType.OneTime`; the client throws otherwise. Added `type`, `preferredCountry`, `paymentReference`, `showShippingOptions` and `customerCountry`.
- **`createPaymentLink()` response:** the API returns `{ uuid, url, shortUrl }`. The old typed `paymentUrl` was always `undefined`. It is now filled in as a deprecated alias of `url`.
- **`OrderResponse` types:** `storeUuid` is optional (only in the create-order response). `expiresAt` and `paymentUrl` are `string | null`. `refunds` is `OrderRefund[]`, whose `amount` is a `string` as returned by `GET /orders/:uuid`. Address fields and `paymentIntents[].serviceFee` can be `null`, and `paymentIntents[].paymentMethodMetadata` fields are optional.
- **`RefundResponse.status`** is typed as the refund status values (`PENDING`, `PROCESSING`, `SUCCESSFUL`, `REJECTED`, `CANCELED`) instead of `string`.
- **`PaymentMethodsResponse`** has `id` (what the API returns); `uuid` is optional and deprecated.
- **`PayoutOutputType`** gains `JSON` and `CSV`. `XML` isn't a documented export type and is deprecated.
- **Token verification** (`validateOrder`, `validateWebhook`, `isOrderPaid`, `validateRefundWebhook`, `validateShippingWebhook`) only accepts HS256, the algorithm Montonio signs with.
- **`endpoints` option** is now merged with the default endpoints. Previously a partial object replaced all of them, leaving the others `undefined`.

### Packaging

- The `uuid` dependency was removed; the client uses `crypto.randomUUID()` from Node.js. `uuid` 13 is ESM-only, so the CommonJS build could not be `require()`d on Node 18 or on Node 20 before 20.19.

---

## Development

Development tooling (ESLint 10) needs Node.js `^20.19.0 || ^22.13.0 || >=24`. The published package supports Node.js 18+.

```bash
npm install
npm run lint:check   # lint without changes (npm run lint also applies --fix)
npm run build
npm test
```

## Contributing

Contributions are welcome! Please submit a pull request or create an issue to get started.

## License

[MIT License](/LICENSE)
