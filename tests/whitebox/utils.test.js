
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isText,
  isEmail,
  money,
  userView,
  productView,
  orderView,
  validAddress
} from "../../server/utils.js";

// 1. Kiểm thử isText()
test("isText - accepts valid text", () => {
  assert.equal(isText("Thread Theory"), true);
});

test("isText - rejects empty and whitespace strings", () => {
  assert.equal(isText(""), false);
  assert.equal(isText("   "), false);
});

test("isText - rejects non-string values", () => {
  assert.equal(isText(123), false);
  assert.equal(isText(null), false);
  assert.equal(isText(undefined), false);
});

// 2. Kiểm thử isEmail()
test("isEmail - accepts valid email", () => {
  assert.equal(isEmail("test@example.com"), true);
});

test("isEmail - rejects invalid email", () => {
  assert.equal(isEmail("testexample.com"), false);
  assert.equal(isEmail("test@"), false);
  assert.equal(isEmail("@example.com"), false);
  assert.equal(isEmail(""), false);
  assert.equal(isEmail(null), false);
});

// 3. Kiểm thử money()
test("money - rounds decimal values to two places", () => {
  assert.equal(money(10.126), 10.13);
  assert.equal(money(10.124), 10.12);
});

test("money - handles integer and negative values", () => {
  assert.equal(money(100), 100);
  assert.equal(money(-10.126), -10.13);
});

test("money - converts numeric strings", () => {
  assert.equal(money("25.5"), 25.5);
});

// 4. Kiểm thử userView()
test("userView - converts user data", () => {
  const result = userView({
    id: 1,
    name: "Dat",
    email: "dat@example.com",
    role: "customer",
    addresses: [{ city: "Hanoi" }]
  });

  assert.equal(result.id, 1);
  assert.equal(result.name, "Dat");
  assert.equal(result.email, "dat@example.com");
  assert.equal(result.role, "customer");
  assert.equal(result.addresses.length, 1);
});

test("userView - uses empty addresses when missing", () => {
  const result = userView({
    id: 2,
    name: "Test",
    email: "test@example.com",
    role: "customer"
  });

  assert.deepEqual(result.addresses, []);
});

// 5. Kiểm thử productView()
test("productView - converts product data", () => {
  const result = productView({
    id: 1,
    name: "T-Shirt",
    description: "Basic shirt",
    price: "199000",
    stock: 10,
    low_stock_threshold: 2,
    image: "shirt.jpg",
    category: "shirt",
    is_featured: true,
    variants: [{ id: "M", stock: 5 }],
    created_at: "2026-01-01"
  });

  assert.equal(result.price, 199000);
  assert.equal(result.featured, true);
  assert.equal(result.variants.length, 1);
});

test("productView - uses empty variants when missing", () => {
  const result = productView({
    id: 2,
    name: "Pants",
    price: "100000"
  });

  assert.deepEqual(result.variants, []);
});

// 6. Kiểm thử orderView()
test("orderView - converts order data", () => {
  const result = orderView({
    id: 1,
    user_id: 10,
    items: [],
    total_amount: "500000",
    status: "processing",
    payment_status: "simulated",
    shipping_address: {},
    tracking_number: "TRACK001",
    carrier: "GHN",
    created_at: "2026-01-01"
  });

  assert.equal(result.userId, 10);
  assert.equal(result.total, 500000);
  assert.equal(result.status, "processing");
  assert.equal(result.carrier, "GHN");
});

// 7. Kiểm thử validAddress()
test("validAddress - accepts complete address", () => {
  const address = {
    name: "Dat",
    line1: "123 Nguyen Trai",
    city: "Hanoi",
    state: "Thanh Xuan",
    postalCode: "100000",
    country: "Vietnam"
  };

  assert.equal(validAddress(address), true);
});

test("validAddress - rejects missing fields", () => {
  const address = {
    name: "Dat",
    line1: "123 Nguyen Trai",
    city: "Hanoi"
  };

  assert.equal(validAddress(address), false);
});

test("validAddress - rejects empty fields", () => {
  const address = {
    name: "Dat",
    line1: " ",
    city: "Hanoi",
    state: "Thanh Xuan",
    postalCode: "100000",
    country: "Vietnam"
  };

  assert.equal(validAddress(address), false);
});

test("validAddress - rejects null or undefined", () => {
  assert.equal(validAddress(null), null);
  assert.equal(validAddress(undefined), undefined);
});
