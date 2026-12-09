import "dotenv/config";
import bcrypt from "bcryptjs";
import pg from "pg";

const connectionString=process.env.TEST_DATABASE_URL||process.env.DATABASE_URL;
if(!connectionString)throw new Error("TEST_DATABASE_URL is required");
const databaseName=new URL(connectionString).pathname.replace(/^\//,"");
if(!/(^|_)test$/i.test(databaseName))throw new Error("Refusing to seed a non-test database: "+databaseName);
const pool=new pg.Pool({connectionString});
const adminEmail=(process.env.ADMIN_EMAIL||"admin@thread.local").toLowerCase();
const fixtureEmail="postman-coupon@example.test";
try{
 await pool.query("TRUNCATE TABLE users CASCADE");
 await pool.query("TRUNCATE TABLE revoked_tokens,contacts,subscribers,newsletters");
 await pool.query("DELETE FROM products WHERE name ILIKE 'Postman Test%'");
 await pool.query("UPDATE products SET stock=45,variants=$2 WHERE id=$1",["11111111-1111-4111-8111-111111111111",JSON.stringify([
  {id:"size-s",name:"S",stock:8,price:390000},{id:"size-m",name:"M",stock:16,price:390000},
  {id:"size-l",name:"L",stock:14,price:390000},{id:"size-xl",name:"XL",stock:7,price:390000}
 ])]);
 const adminHash=await bcrypt.hash(process.env.ADMIN_PASSWORD||"Admin123!",12);
 const fixtureHash=await bcrypt.hash("PostmanTest123!",12);
 await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Postman Admin',$1,$2,'admin')",[adminEmail,adminHash]);
 const fixture=await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Postman Fixture Customer',$1,$2,'customer') RETURNING id",[fixtureEmail,fixtureHash]);
 await pool.query("INSERT INTO coupons(code,discount_percentage,expires_at,is_active,user_id) VALUES('POSTMAN10',10,NOW()+INTERVAL '30 days',true,$1)",[fixture.rows[0].id]);
 console.log("Postman test database seeded safely: "+databaseName);
 console.log("Admin: "+adminEmail+" / "+(process.env.ADMIN_PASSWORD||"Admin123!"));
 console.log("Fixture customer: "+fixtureEmail+" / PostmanTest123!");
}finally{await pool.end();}
