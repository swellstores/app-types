# Swell App Types

TypeScript bindings for Swell Apps.

## Install

```bash
npm install @swell/app-types -D
-- Or
yarn add @swell/app-types -D
```

Functions using `req.appSecrets` or `req.oauth` require `@swell/app-types` 1.4.0 or later.
If your app already has this dependency, update it there too. `swell schema function --format=dts`
uses the app's installed version first.

## Usage

The following is a minimal `tsconfig.json` for use alongside this package:

**`tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "esnext",
    "module": "esnext",
    "lib": ["esnext", "webworker"],
    "types": ["@swell/app-types"]
  }
}
```

### Importable Types

It's not always possible (or desirable) to modify the `tsconfig.json` settings for a project to include all the Swell app types. For use cases like that, this package provides importable versions of its types, which are usable with no additional `tsconfig.json` setup. For example:

```ts
import type { SwellRequest } from "@swell/app-types/index.js"

export default async function (request: SwellRequest) {
  return { success: true }
}
```

### Checkout and payment component context

`SwellCheckoutContext` is the `context` of an app component in a checkout place: the place's `target`, the cart's public fields (`SwellCheckoutCart`, with `SwellCheckoutCartItem` and `SwellCheckoutAddress`), the open `step`, the `item`, delivery `method` or `order` the place shows (`SwellCheckoutOrder`), and `domain`, the hostname of the page that shows the component (no scheme, no port; for a checkout on a custom domain, that domain). `SwellPaymentContext` is the `context` of a payment method's component, in its option (`checkout.payment.methods`) or in place of the checkout's Pay button (`checkout.payment.button`), with the selected method as `SwellPaymentMethodInfo`, the same `domain` and, in `checkout.payment.button`, `label`, the text of the checkout's Pay button. Its `submit` and `redirect` handlers receive `SwellPaymentSubmitData` and `SwellPaymentRedirectData` and return `SwellPaymentSubmitResult`. `@swell/apps-sdk/components` re-exports them under the names `CheckoutContext`, `CheckoutCart`, `CheckoutCartItem`, `CheckoutOrder`, `PaymentContext`, `PaymentMethodInfo`, `PaymentSubmitData`, `PaymentRedirectData` and `PaymentSubmitResult`.

### Checkout component props

`SwellCheckoutComponentProps` is what a component the merchant placed in the checkout, or a shipping extension's component inside its delivery option, gets on top of the props of every component: its `SwellCheckoutContext`, and `cart`, the methods that change the cart (`SwellCheckoutCartMethods`). They are named and shaped as in swell-js: `addItem(item)`, `updateItem(id, item)`, `removeItem(id)`, `setItems(items)`, `applyCoupon(code)`, `removeCoupon()`, `applyGiftcard(code)` and `removeGiftcard(id)`, an item being a `SwellCheckoutCartItemInput`. Each resolves with the new `SwellCheckoutCart` once the checkout shows it, and rejects with the server's message; one a payment method's own component calls while its payment runs is refused at once. `cart` is missing on the order page, whose cart is the placed order. A payment method's component gets `SwellPaymentCartMethods`: these methods and, for the chosen method's component in `checkout.payment.button`, `submitOrder({ billing })`, which places the order as the checkout's Pay button does with `billing` merged into the cart's billing, and resolves with the placed `SwellCheckoutOrder` or rejects with the checkout's or the order's message. That component also gets `checkout` (`SwellPaymentCheckoutMethods`): `validate()` resolves with whether the checkout could place the order now, as far as the page knows without the server, and with false once it showed the shopper what to fix, so the button calls it in its click handler before the provider's window opens. `@swell/apps-sdk/components` re-exports the types as `CheckoutCartMethods`, `PaymentCartMethods`, `PaymentCheckoutMethods` and `CheckoutCartItemInput`, with `CheckoutComponentProps` for the whole props.

## Editing

`index.d.ts` is the source of the types. `index.ts`, the importable form, is generated from it by `npm run build`, which also runs when the package is packed or published. `npm run check` fails when `index.ts` differs from what the build writes.
