import {readdir,readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";
const dir=fileURLToPath(new URL("../database/",import.meta.url));
export async function runMigrations(pool){
 const client=await pool.connect();
 try{
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY,applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
  const files=(await readdir(dir)).filter(f=>/^\d+.*\.sql$/.test(f)).sort();
  for(const version of files){
   const found=await client.query("SELECT 1 FROM schema_migrations WHERE version=$1",[version]);
   if(found.rowCount)continue;
   await client.query("BEGIN");
   try{
    await client.query(await readFile(path.join(dir,version),"utf8"));
    await client.query("INSERT INTO schema_migrations(version) VALUES($1)",[version]);
    await client.query("COMMIT");console.log("Applied migration",version);
   }catch(error){await client.query("ROLLBACK");throw error;}
  }
 }finally{client.release();}
}
