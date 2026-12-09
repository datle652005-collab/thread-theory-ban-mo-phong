
import test from "node:test";
import assert from "node:assert/strict";

const BASE_URL = "http://localhost:5011";
const email = `whitebox_${Date.now()}@example.test`;
const password = "Test123456";

async function post(path, body) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const data = await response.json();
  return { status: response.status, data };
}

// ĐĂNG KÝ

test("Đăng ký thành công", async () => {
  const result = await post("/api/auth/signup", {
    name: "Whitebox Tester",
    email,
    password
  });

  assert.equal(result.status, 201);
  assert.ok(result.data.token);
  assert.equal(result.data.user.email, email);
});

test("Đăng ký thất bại khi tên rỗng", async () => {
  const result = await post("/api/auth/signup", {
    name: "   ",
    email: `empty_${Date.now()}@example.test`,
    password
  });

  assert.equal(result.status, 400);
});

test("Đăng ký thất bại khi email không hợp lệ", async () => {
  const result = await post("/api/auth/signup", {
    name: "Tester",
    email: "email-khong-hop-le",
    password
  });

  assert.equal(result.status, 400);
});

test("Đăng ký thất bại khi mật khẩu dưới 6 ký tự", async () => {
  const result = await post("/api/auth/signup", {
    name: "Tester",
    email: `short_${Date.now()}@example.test`,
    password: "123"
  });

  assert.equal(result.status, 400);
});

test("Đăng ký thất bại khi mật khẩu không phải chuỗi", async () => {
  const result = await post("/api/auth/signup", {
    name: "Tester",
    email: `type_${Date.now()}@example.test`,
    password: 123456
  });

  assert.equal(result.status, 400);
});

test("Đăng ký thất bại khi email đã tồn tại", async () => {
  const result = await post("/api/auth/signup", {
    name: "Duplicate Tester",
    email,
    password
  });

  assert.equal(result.status, 409);
});

// ĐĂNG NHẬP

test("Đăng nhập thành công", async () => {
  const result = await post("/api/auth/login", {
    email,
    password
  });

  assert.equal(result.status, 200);
  assert.ok(result.data.token);
});

test("Đăng nhập thành công khi email có chữ hoa và khoảng trắng", async () => {
  const result = await post("/api/auth/login", {
    email: `  ${email.toUpperCase()}  `,
    password
  });

  assert.equal(result.status, 200);
});

test("Đăng nhập thất bại khi mật khẩu sai", async () => {
  const result = await post("/api/auth/login", {
    email,
    password: "WrongPassword123"
  });

  assert.equal(result.status, 401);
});

test("Đăng nhập thất bại khi email không tồn tại", async () => {
  const result = await post("/api/auth/login", {
    email: `unknown_${Date.now()}@example.test`,
    password
  });

  assert.equal(result.status, 401);
});
