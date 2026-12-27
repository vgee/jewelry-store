import Stripe from "stripe";
import dotenv from "dotenv";

dotenv.config();

const stripeSecret = process.env.STRIPE_SECRET_KEY;
if (!stripeSecret) {
  throw new Error("STRIPE_SECRET_KEY is not set in environment");
}

const stripe = new Stripe(stripeSecret, { apiVersion: "2022-11-15" });

type LineItem = {
  price_data: {
    currency: string;
    product_data: { name: string };
    unit_amount: number;
  };
  quantity: number;
};

type CheckoutItem = {
  id: string;
  name: string;
  unit_amount: number;
  currency: string;
};

// Product prices are authoritative on the server. Never trust price or name
// fields supplied by a browser.
const catalog: Readonly<Record<string, CheckoutItem>> = {
  p1: { id: "p1", name: "Silver Necklace", unit_amount: 2999, currency: "usd" },
  p2: { id: "p2", name: "Gold Ring", unit_amount: 4999, currency: "usd" },
  p3: { id: "p3", name: "Pearl Earrings", unit_amount: 1999, currency: "usd" },
};

export class CheckoutValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckoutValidationError";
  }
}

export async function createCheckoutSession(body: any) {
  const { items } = body || {};
  if (!items || !Array.isArray(items)) {
    throw new CheckoutValidationError("Items are required and must be an array");
  }
  if (items.length === 0 || items.length > 100) {
    throw new CheckoutValidationError("Items must contain between 1 and 100 entries");
  }

  const line_items: LineItem[] = items.map((it: any) => {
    if (!it || typeof it.id !== "string") {
      throw new CheckoutValidationError("Each item must have a valid id");
    }

    const product = catalog[it.id];
    if (!product) {
      throw new CheckoutValidationError(`Unknown product: ${it.id}`);
    }

    if (
      typeof it.quantity !== "number" ||
      !Number.isInteger(it.quantity) ||
      it.quantity < 1 ||
      it.quantity > 100
    ) {
      throw new CheckoutValidationError("Item quantity must be an integer from 1 to 100");
    }

    return {
      price_data: {
        currency: product.currency,
        product_data: { name: product.name },
        unit_amount: product.unit_amount,
      },
      quantity: it.quantity,
    };
  });

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    mode: "payment",
    line_items,
    success_url: process.env.CHECKOUT_SUCCESS_URL || "http://localhost:3000/checkout/success",
    cancel_url: process.env.CHECKOUT_CANCEL_URL || "http://localhost:3000/checkout/cancel",
  });

  return { id: session.id, url: session.url };
}
