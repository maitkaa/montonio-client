# Montonio API coverage matrix

Audit of `@almightytech/montonio-client` against the official documentation at
[docs.montonio.com](https://docs.montonio.com) (source: `https://docs.montonio.com/llms-full.txt`, fetched 1 January 2027).

The audit was done on v1.1.1. The **Status** column shows the state **after** the follow-up changes on branch
`chore/deps-and-api-audit`. Each row's **Notes** keep the original finding ("Was: …") and say what changed.

Legend: ✅ implemented and matches the docs · ✅ fixed: was a mismatch, now matches · ✅ added: was missing, now implemented · ⚠️ implemented but differs from the docs · ❌ missing

## Payments API (Stargate)

Base URLs: production `https://stargate.montonio.com/api`, sandbox `https://sandbox-stargate.montonio.com/api`. The client uses both correctly.

| Endpoint / feature | Client | Status | Notes |
| --- | --- | --- | --- |
| JWT auth for GET (Bearer) and POST (`{ data: token }`), HS256 | `getAuthorizationHeader`, `signPayload` (used by every POST) | ✅ | GET tokens expire after 10 min; docs recommend 1 h. Both are valid. Incoming tokens (order, refund and shipping webhooks) are now verified with `algorithms: ["HS256"]` only. |
| `GET /stores/payment-methods` | `getPaymentMethods()` | ✅ fixed | Was: response has `id`, but `PaymentMethodsResponse` typed it as `uuid`; `applePay`, `googlePay` and `mobilePay` were missing from `PaymentMethods`; `requiredToBeEnabled` was missing on card/wallet entries; `uiPosition` is not in the documented example. Now: `id` is typed (`uuid` kept as optional, deprecated), `applePay`/`googlePay`/`mobilePay` added (optional, only present when enabled), `requiredToBeEnabled?` added, `uiPosition` is optional. |
| `POST /orders` | `createOrder()`, `createOrderWithDetails()` (new) | ✅ fixed | Was: `PaymentMethod` lacked `applePay`, `googlePay` and `mobilePay`; `Order` lacked `expiresIn`, `sessionUuid` and `merchantReferenceDisplay`; `methodOptions` was required; only `paymentUrl` was returned and the created order (with its `uuid`) was discarded. Now: the three method identifiers are added; the three `Order` fields are added (`expiresIn` is validated as a whole number from 5 to 44640); `methodOptions` is optional; `createOrderWithDetails()` returns the full created `OrderResponse`. `createOrder()` still returns the payment URL. The old `CardPaymentsOptions`/`MobileWalletOptions` are no longer documented and are marked deprecated. |
| Order token validation (return URL `order-token`) | `validateOrder()`, `isOrderPaid()` | ✅ fixed | Checks signature (HS256) and `accessKey`. Was: `paymentLinkUuid` (payment-link orders) was not typed. Now: `PaymentDetails.paymentLinkUuid?` is typed, and `paymentProviderName` is `string \| null`. |
| `GET /orders/:orderUuid` | `getOrder()` | ✅ fixed | Was: `OrderResponse.storeUuid` is not in the documented response; `expiresAt` and `paymentUrl` can be `null`; `refunds[].amount` is a string but was typed as `number`; `paymentMethodType` can be `applePay`/`googlePay`/`mobilePay`. Now: `storeUuid` is optional (it only appears in the `POST /orders` response); `expiresAt`/`paymentUrl` are `string \| null`; `refunds` is `OrderRefund[]` with `amount: string`; the new enum values are covered; address fields, `serviceFee` and `paymentMethodMetadata` fields are nullable/optional as in the example. The path parameter is URL-encoded. |
| `POST /refunds` | `createRefund(orderUuid, amount, options?)` | ✅ fixed | Was: the idempotency key was generated internally on every call, so a retry created a second refund, and callers couldn't pass their own key; `RefundResponse.status`/`type` were untyped strings. Now: `createRefund(orderUuid, amount, { idempotencyKey })` sends the caller's key (the two-argument form still works and generates a UUID v4 with `crypto.randomUUID()`); `status` is typed with `RefundStatus` values. `type` stays `string` because only `PARTIAL_REFUND` is documented. |
| Refund webhook (`refundToken`) | `validateRefundWebhook()` | ✅ added | Was: missing; `validateWebhook()` typed every token as `PaymentDetails`, but refund tokens carry `refundUuid`, `refundStatus`, `refundStatusDescription`, `refundAmount`, `orderUuid`. Now: `validateRefundWebhook(refundToken)` verifies signature and `accessKey` and returns `RefundWebhookPayload`. |
| Order webhook (`orderToken`) | `validateWebhook()` | ✅ | Signature + `accessKey` check (same logic as `validateOrder()`). |
| `POST /payment-links` | `createPaymentLink()` | ✅ fixed | Was: **response mismatch**: the API returns `{ uuid, url, shortUrl }`, but the client typed `{ paymentUrl, uuid }`, so `paymentUrl` was `undefined`. **Request mismatch**: the docs mark `description`, `locale`, `askAdditionalInfo` and `expiresAt` as required and `merchantReference`/`returnUrl` as optional; the client required `merchantReference`/`returnUrl` and had no `askAdditionalInfo`/`expiresAt`; `type`, `preferredCountry`, `paymentReference`, `showShippingOptions`, `customerCountry` were missing. Now: request type follows the docs (all fields added; `expiresAt` accepts a `Date` or an ISO string); the client rejects `merchantReference` on non-`one_time` links and `showShippingOptions` without `askAdditionalInfo: true` + `customerCountry`; the response is `{ uuid, url, shortUrl }` plus `paymentUrl` as a deprecated alias of `url`. **Breaking** (types), see below. |
| `POST /sessions` (embedded cards) | `createSession()` | ✅ added | Was: missing. Body `{ data: token }` with `{ accessKey }`; returns `{ uuid }`. Use the UUID as `Order.sessionUuid`. |
| `GET /stores/:storeUuid/payouts` | `listPayouts()` | ✅ | |
| `GET /stores/:storeUuid/payouts/:payoutUuid/export-:type` | `exportPayments()` | ✅ fixed | Was: docs list `excel/json/csv`; `PayoutOutputType` had `excel` and `xml`, and `xml` is not documented. Now: `JSON` and `CSV` added; `XML` kept only as a deprecated member so existing code compiles (it is sent as-is and may be rejected by the API). |
| `GET /store-balances` | `getStoreBalances()` | ✅ | |
| Client option `endpoints` | constructor | ✅ fixed | Not in the original audit. A partial `endpoints` object used to replace all default endpoints (the rest became `undefined`); it is now merged with the defaults. |

## Shipping API v2

Base URLs: production `https://shipping.montonio.com/api/v2`, sandbox `https://sandbox-shipping.montonio.com/api/v2`.
Was: **the client used `https://shipping.montonio.com/api` (no `/v2`)**, so every shipping call targeted the wrong base path.
Now: ✅ fixed. Both default URLs include `/v2`; a custom `url` must include it too.

| Endpoint / feature | Client | Status | Notes |
| --- | --- | --- | --- |
| JWT auth (Bearer for all methods) | base client | ✅ | |
| `GET /carriers` | `getCarriers()` | ✅ fixed | Was: `Carrier` typed `supportedCountries`, which the v2 response doesn't have, and was missing `id`, `contracts[]`, `hasMontonioContract`, `supportedContractTypes`. Now: v2 `Carrier` and `CarrierContract` types. |
| `GET /shipping-methods` | `getShippingMethods()` | ✅ fixed | Was: v2 returns `{ countries: [{ countryCode, carriers: [{ carrierCode, shippingMethods: [{ type, subtypes[], constraints }] }] }] }`, but the client expected `{ shippingMethods: [{ uuid, name, type, carrierCode, supportedCountries }] }`. Now: returns `CountryShippingMethods[]` (the `countries` array). **Breaking** (return type). |
| `GET /shipping-methods/pickup-points` | `getPickupPoints()` | ✅ fixed | Was: the client called `/pickup-points`; `type` values are camelCase (`parcelMachine`, `parcelShop`, `postOffice`), but `PickupPointSubtype` used snake_case; the response adds `additionalServices` and a top-level `countryCode`; pickup points have no `country` or lat/long in the example. Now: correct path, camelCase enum values, `additionalServices` typed, `country`/`latitude`/`longitude` optional. **Breaking** (enum values). |
| `GET /shipping-methods/courier-services` | `getCourierServices(carrierCode, countryCode)` | ✅ added | Was: missing. Returns `CourierService[]` (`id`, `name`, `type`, `carrierCode`, `additionalServices`). |
| `POST /shipping-methods/filter-by-parcels` | `filterShippingMethodsByParcels({ destination, source?, parcels })` | ✅ added | Was: missing. `destination`/`source` are sent as query params, `{ parcels }` as the body. Returns `CountryShippingMethods[]`. |
| `POST /shipping-methods/rates` | `getShippingRates(request, filter?)` | ✅ added | Was: missing. Optional `carrierCode`/`shippingMethodType` query filter; body `{ destination, parcels: [{ items: [...] }] }`. Returns the full `ShippingRatesResponse`. |
| `POST /shipments` | `createShipment()` | ✅ fixed | Was: the request had `pickupPointId`, which isn't a v2 field (the pickup point goes in `shippingMethod.id`), and was missing `sender`, `products`, `montonioOrderUuid`, `orderComment`, `synchronous` and `shippingMethod.additionalServices`/`parcelHandoverMethod`/`lockerSize`; `ShippingMethodType` values `pickup_point`/`courier` should be `pickupPoint`/`courier`; the response uses `id` (not `uuid`) and has no `trackingCode`/`trackingUrl`/`labelUrl`/`carrier`; tracking is in `parcels[].carrierParcelId`/`trackingLink`. Now: all request fields added; `pickupPointId` is deprecated, never sent, and copied into `shippingMethod.id` for pickup point shipments; `merchantReference` and `receiver.email` are optional, as documented; enum values fixed; response is the v2 `ShipmentResponse` (incl. `parcels[].dropOffPin`). `ApiError.status` exposes e.g. `409` (shipment already exists). **Breaking** (enum values, response type). |
| `PATCH /shipments/{shipmentId}` | `updateShipment(shipmentId, data)` | ✅ added | Was: missing. Updates `shippingMethod`, `parcels`, `receiver`, `sender` (partial receiver/sender allowed); only possible in status `registrationFailed` or `registered`. |
| `GET /shipments/{shipmentId}` | `getShipment()` | ✅ fixed | Was: same response mismatch as create. Now: v2 `ShipmentResponse`; ID is URL-encoded. |
| `POST /label-files` | `createLabelFile()` | ✅ added | Was: missing. Body `shipmentIds`, optional `pageSize`, `labelsPerPage`, `orderLabelsBy`, `synchronous`. The client validates 1–100 shipment IDs (the labels guide, `/api/shipping-v2/guides/labels`, says "The Label File can contain up to 100 shipments"). |
| `GET /label-files/{labelFileId}` | `getLabelFile()` | ✅ added | Was: missing. Returns `{ id, status, pageSize, labelsPerPage, orderLabelsBy, labelFileUrl }` (`labelsPerPage` is `number \| string` because the docs show both). |
| `GET /shipments/{uuid}/label` | `getShipmentLabel()` (deprecated) | ✅ fixed | Was: not a v2 endpoint; labels are created with `POST /label-files`. Now: kept for compatibility but implemented with a synchronous label file for the single shipment (`POST /label-files` with `synchronous: true`, which the docs support), returning `labelFileUrl`. It throws a clear error pointing to `createLabelFile()`/`getLabelFile()` if the file is not `ready`. Deprecated in favour of the label file methods. |
| `POST /webhooks` | `createWebhook({ url, enabledEvents })` | ✅ added | Was: missing. `ShippingWebhookEventType` enum covers all six documented events. |
| `GET /webhooks` | `listWebhooks()` | ✅ added | Was: missing. Returns the unwrapped `data` array. |
| `DELETE /webhooks/{webHookId}` | `deleteWebhook(webhookId)` | ✅ added | Was: missing. |
| Shipping webhook verification (`{ payload: JWT }`) | `validateShippingWebhook(body \| token)` | ✅ added | Was: missing. Verifies the JWT in the `{ payload }` body with the secret key (HS256) and returns the decoded event: `eventId`, `eventType`, `shipmentId`/`labelFileId`, `created`, `data`, `iat`, `exp`, as a discriminated union on `eventType` (`ShipmentWebhookEvent` / `LabelFileWebhookEvent`). The documented shipping tokens carry no `accessKey`, so only the signature, expiry and presence of `eventType` are checked. |

## Breaking changes

Changes made to match the real API that can break existing code (details and migration notes are in the README, section "Breaking changes"):

### Shipping

- Base URL now includes `/v2` (the old one didn't point at Shipping API v2, so shipping code depending on the old shapes was not working against the real API anyway).
- `ShippingMethodType.PickupPoint` is `"pickupPoint"` (was `"pickup_point"`); `CourierDelivery` is a deprecated alias of the new `Courier`.
- `PickupPointSubtype` values are camelCase.
- `getShippingMethods()` returns `CountryShippingMethods[]`.
- `Carrier`, `PickupPoint`, `ShipmentResponse` use the v2 shapes (`ShipmentResponse.id`, per-parcel tracking; `uuid`, `trackingCode`, `trackingUrl`, `labelUrl`, `carrier`, `shippingMethodType` removed).
- `CreateShipmentRequest.pickupPointId` is deprecated and mapped to `shippingMethod.id`.
- `getShipmentLabel()` is deprecated and now creates a synchronous label file.

### Payments

- `PaymentLinkOptions`: `description`, `locale`, `askAdditionalInfo`, `expiresAt` are required; `merchantReference`, `returnUrl`, `notificationUrl` are optional; `merchantReference` requires `type: one_time`.
- `PaymentLinkResponse` is `{ uuid, url, shortUrl }` (+ deprecated `paymentUrl` alias, which used to be `undefined`).
- `OrderResponse`: optional `storeUuid`, nullable `expiresAt`/`paymentUrl`/addresses/`serviceFee`, `refunds` typed as `OrderRefund[]` with string `amount`.
- `RefundResponse.status` typed with refund status values; `PaymentMethodsResponse.id` added (`uuid` deprecated).
- `PayoutOutputType.XML` deprecated (`JSON`, `CSV` added).
- Incoming tokens are only accepted when signed with HS256.
- The `endpoints` constructor option is merged with the defaults instead of replacing them.

### Packaging

- `uuid` dependency removed (`crypto.randomUUID()` is used instead). This fixes `require()` of the CommonJS build on Node 18 and Node 20 < 20.19, which failed because `uuid` 13 is ESM-only.

## Other documented areas

- Legacy Payments V1, legacy Shipping, Hire-Purchase/Split token flows and the Connect Montonio flow for plugins are older or plugin-specific and are out of scope for this client.
- UI widgets (Montonio Checkout JS SDK) run in the browser and are out of scope, apart from `POST /sessions`.
